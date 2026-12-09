import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useStripeTerminal } from '@stripe/stripe-terminal-react-native';
import { Colors } from '../../../important/Colors';
import { useLanguage } from '../../Localization/LanguageContext';
import {
  createStripePaymentIntent,
  ensureStripeTerminalLocation,
  ensureTerminalPermissions,
  verifyPaymentIntentStatus,
} from '../../Services/stripeTerminal';

const TapToPayModal = ({
  visible,
  amount,
  branchId,
  description,
  onSuccess,
  onCancel,
}) => {
  const { t } = useLanguage();
  const cancelledRef = useRef(false);
  const runningRef = useRef(false);
  const simulatedRef = useRef(false);
  const simReaderResolveRef = useRef(null);

  const {
    initialize,
    isInitialized,
    connectedReader,
    easyConnect,
    discoverReaders,
    cancelDiscovering,
    connectReader,
    getLocations,
    supportsReadersOfType,
    retrievePaymentIntent,
    collectPaymentMethod,
    confirmPaymentIntent,
    cancelCollectPaymentMethod,
  } = useStripeTerminal({
    onUpdateDiscoveredReaders: readers => {
      if (readers?.length > 0 && simReaderResolveRef.current) {
        const resolve = simReaderResolveRef.current;
        simReaderResolveRef.current = null;
        resolve(readers[0]);
      }
    },
  });

  const [statusText, setStatusText] = useState('');
  const [phase, setPhase] = useState('idle'); // 'idle' | 'working' | 'collecting' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [simulated, setSimulated] = useState(false);

  const toggleSimulated = useCallback(val => {
    simulatedRef.current = val;
    setSimulated(val);
  }, []);

  const startTapToPayFlow = useCallback(async () => {
    if (runningRef.current) {
      return;
    }
    runningRef.current = true;
    cancelledRef.current = false;
    setErrorMsg('');
    setPhase('working');

    try {
      // 1. Runtime permissions (Android Location)
      setStatusText(t('tapToPayConnecting'));
      const hasPerms = await ensureTerminalPermissions();
      if (!hasPerms) {
        throw new Error('Location permission is required for Stripe Tap to Pay.');
      }
      if (cancelledRef.current) {return;}

      // 2. Initialize Stripe Terminal SDK
      if (!isInitialized) {
        const initRes = await initialize();
        if (initRes?.error) {
          throw new Error(initRes.error.message || 'Stripe Terminal initialization failed.');
        }
      }
      if (cancelledRef.current) {return;}

      // 2.5 On emulators / simulators in __DEV__, auto-switch to simulated reader if hardware Tap to Pay is unsupported
      if (__DEV__ && !simulatedRef.current) {
        try {
          const supportRes = await supportsReadersOfType({
            deviceType: 'tapToPay',
            discoveryMethod: 'tapToPay',
            simulated: false,
          });
          if (!supportRes?.readerSupportResult) {
            simulatedRef.current = true;
            setSimulated(true);
          }
        } catch (e) {
          // Ignore support check error and proceed
        }
      }

      // 3. Create PaymentIntent on backend
      setStatusText(t('tapToPayConnecting'));
      const { clientSecret, locationId: backendLocationId } =
        await createStripePaymentIntent({
          amountEur: amount,
          branchId,
          description: description || `POS Order €${amount}`,
        });
      if (cancelledRef.current) {return;}

      // 4. Connect Tap to Pay reader if not already connected
      if (!connectedReader) {
        let resolvedLocationId = backendLocationId;
        if (!resolvedLocationId) {
          const locRes = await getLocations({ limit: 1 });
          if (!locRes?.error && locRes?.locations?.length > 0) {
            resolvedLocationId = locRes.locations[0].id;
          }
        }
        if (!resolvedLocationId) {
          resolvedLocationId = await ensureStripeTerminalLocation();
        }

        const connectRes = await easyConnect({
          discoveryMethod: 'tapToPay',
          locationId: resolvedLocationId,
          simulated: simulatedRef.current,
          autoReconnectOnUnexpectedDisconnect: true,
        });
        if (connectRes?.error) {
          if (simulatedRef.current) {
            // Android Emulators lack NfcAdapter, so TapToPay throws "Device does not have NFC."
            // even in simulated mode. Fall back to Stripe's Simulated Bluetooth Reader.
            const simReader = await new Promise((resolve, reject) => {
              const timeoutId = setTimeout(() => {
                simReaderResolveRef.current = null;
                reject(new Error('Simulated reader discovery timed out.'));
              }, 10000);
              simReaderResolveRef.current = reader => {
                clearTimeout(timeoutId);
                resolve(reader);
              };
              discoverReaders({
                discoveryMethod: 'bluetoothScan',
                simulated: true,
              }).then(res => {
                if (res?.error) {
                  clearTimeout(timeoutId);
                  simReaderResolveRef.current = null;
                  reject(new Error(res.error.message || 'Failed to discover simulated reader.'));
                }
              });
            });
            try {
              await cancelDiscovering();
            } catch (e) {
              // Ignore if already stopped
            }
            const btConnectRes = await connectReader({
              discoveryMethod: 'bluetoothScan',
              reader: simReader,
              locationId: resolvedLocationId,
            });
            if (btConnectRes?.error) {
              throw new Error(btConnectRes.error.message || 'Failed to connect simulated reader.');
            }
          } else {
            throw new Error(connectRes.error.message || 'Failed to connect Tap to Pay reader.');
          }
        }
      }
      if (cancelledRef.current) {return;}

      // 5. Retrieve PaymentIntent into Terminal SDK
      const retrieveRes = await retrievePaymentIntent(clientSecret);
      if (retrieveRes?.error || !retrieveRes?.paymentIntent) {
        throw new Error(
          retrieveRes?.error?.message || 'Failed to retrieve Stripe PaymentIntent.'
        );
      }
      if (cancelledRef.current) {return;}

      // 6. Prompt user to tap card / phone (native NFC sheet)
      setPhase('collecting');
      setStatusText(t('tapToPayReady'));
      const collectRes = await collectPaymentMethod({
        paymentIntent: retrieveRes.paymentIntent,
      });
      if (collectRes?.error || !collectRes?.paymentIntent) {
        throw new Error(
          collectRes?.error?.message || 'Card tap was cancelled or failed.'
        );
      }
      if (cancelledRef.current) {return;}

      // 7. Confirm / capture payment
      setPhase('working');
      setStatusText(t('tapToPayProcessing'));
      const confirmRes = await confirmPaymentIntent({
        paymentIntent: collectRes.paymentIntent,
      });
      if (confirmRes?.error || !confirmRes?.paymentIntent) {
        // Recover if confirm was interrupted (e.g. app backgrounded during NFC tap)
        // and Stripe actually already succeeded on the server.
        const piId = collectRes.paymentIntent?.id;
        let recoveredStatus = await verifyPaymentIntentStatus(piId);
        if (recoveredStatus === 'processing') {
          await new Promise(resolve => setTimeout(resolve, 1500));
          recoveredStatus = await verifyPaymentIntentStatus(piId);
        }
        if (recoveredStatus !== 'succeeded') {
          throw new Error(
            confirmRes?.error?.message || 'Payment confirmation failed.'
          );
        }
      }
      if (cancelledRef.current) {return;}

      setPhase('success');
      setStatusText(t('tapToPaySuccess'));
      const paidIntentId =
        confirmRes?.paymentIntent?.id || collectRes.paymentIntent?.id;
      setTimeout(() => {
        if (!cancelledRef.current) {
          onSuccess?.(paidIntentId);
        }
      }, 600);
    } catch (err) {
      if (!cancelledRef.current) {
        setPhase('error');
        setErrorMsg(err?.message || t('tapToPayFailed'));
        setStatusText(t('tapToPayFailed'));
      }
    } finally {
      runningRef.current = false;
    }
  }, [
    amount,
    branchId,
    cancelDiscovering,
    collectPaymentMethod,
    confirmPaymentIntent,
    connectReader,
    connectedReader,
    description,
    discoverReaders,
    easyConnect,
    getLocations,
    initialize,
    isInitialized,
    onSuccess,
    retrievePaymentIntent,
    supportsReadersOfType,
    t,
  ]);

  useEffect(() => {
    if (visible) {
      startTapToPayFlow();
    } else {
      cancelledRef.current = true;
      runningRef.current = false;
      setPhase('idle');
      setErrorMsg('');
    }
  }, [visible, startTapToPayFlow]);

  const handleClose = async () => {
    cancelledRef.current = true;
    if (phase === 'collecting') {
      try {
        await cancelCollectPaymentMethod();
      } catch (e) {
        // Ignore cancel errors when closing
      }
    }
    onCancel?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('tapToPayTitle')}</Text>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={22} color="#555" />
            </TouchableOpacity>
          </View>

          <Text style={styles.amountText}>€{Number(amount || 0).toFixed(2)}</Text>

          <View style={styles.iconWrap}>
            {phase === 'success' ? (
              <MaterialCommunityIcons
                name="check-circle"
                size={68}
                color="#16a34a"
              />
            ) : phase === 'error' ? (
              <MaterialCommunityIcons
                name="alert-circle"
                size={68}
                color="#dc2626"
              />
            ) : (
              <MaterialCommunityIcons
                name="contactless-payment"
                size={68}
                color={Colors.primary || '#16a34a'}
              />
            )}
          </View>

          {(phase === 'working' || phase === 'collecting') && (
            <ActivityIndicator
              size="small"
              color={Colors.primary || '#16a34a'}
              style={styles.spinner}
            />
          )}

          <Text style={styles.statusText}>{statusText}</Text>

          {!!errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          {__DEV__ && (
            <View style={styles.devRow}>
              <Text style={styles.devLabel}>{t('tapToPaySimulated')}</Text>
              <Switch value={simulated} onValueChange={toggleSimulated} />
            </View>
          )}

          <View style={styles.actions}>
            {phase === 'error' && (
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={startTapToPayFlow}>
                <Text style={styles.retryText}>{t('tapToPayRetry')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.cancelBtn} onPress={handleClose}>
              <Text style={styles.cancelText}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    elevation: 8,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  closeBtn: {
    padding: 4,
  },
  amountText: {
    fontSize: 32,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 18,
  },
  iconWrap: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  spinner: {
    marginBottom: 10,
  },
  statusText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 13,
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 14,
  },
  devRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    marginBottom: 12,
  },
  devLabel: {
    fontSize: 13,
    color: '#4b5563',
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  retryBtn: {
    flex: 1,
    backgroundColor: Colors.primary || '#16a34a',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  retryText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#e5e7eb',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelText: {
    color: '#1f2937',
    fontWeight: '600',
    fontSize: 15,
  },
});

export default TapToPayModal;
