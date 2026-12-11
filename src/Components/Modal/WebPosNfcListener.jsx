import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSelector } from 'react-redux';
import { Pusher } from '@pusher/pusher-websocket-react-native';
import Toast from 'react-native-simple-toast';
import TapToPayModal from './TapToPayModal';
import { resolveStripeBaseUrl } from '../../Services/stripeTerminal';

const POS_TOKEN =
  'as23rlkjadsnlkcj23qkjnfsDKJcnzdfb3353ads54vd3favaeveavgbqaerbVEWDSC';
const PUSHER_API_KEY = 'a1964c3ac950c1a0cdf5';
const PUSHER_CLUSTER = 'mt1';

const WebPosNfcListener = () => {
  const reduxUser = useSelector(state => state?.auth?.userDetails);
  const reduxAccount = useSelector(state => state?.auth?.GetAccount);
  const reduxUserRef = useRef(reduxUser);
  reduxUserRef.current = reduxUser;
  const reduxAccountRef = useRef(reduxAccount);
  reduxAccountRef.current = reduxAccount;

  const [nfcRequest, setNfcRequest] = useState(null);
  const isBusyRef = useRef(false);

  const getLoggedInIdentity = useCallback(async () => {
    let userId = null;
    let branchId = null;

    const rUser = reduxUserRef.current;
    if (rUser) {
      if (rUser.id != null || rUser.user_id != null) {
        userId = String(rUser.id ?? rUser.user_id);
      }
      if (rUser.branch_id != null) {
        branchId = String(rUser.branch_id);
      }
    }

    const rAcc = reduxAccountRef.current;
    if (!branchId && rAcc?.branch_id != null) {
      branchId = String(rAcc.branch_id);
    }

    if (!userId || !branchId) {
      try {
        const stored = await AsyncStorage.getItem('user');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (!userId && (parsed?.id != null || parsed?.user_id != null)) {
            userId = String(parsed.id ?? parsed.user_id);
          }
          if (!branchId && parsed?.branch_id != null) {
            branchId = String(parsed.branch_id);
          }
        }
      } catch (e) {
        // Ignore storage error
      }
    }

    if (!branchId) {
      try {
        const authStr = await AsyncStorage.getItem('AuthDetails');
        if (authStr) {
          const authParsed = JSON.parse(authStr);
          if (authParsed?.branch_id != null) {
            branchId = String(authParsed.branch_id);
          }
        }
      } catch (e) {
        // Ignore storage error
      }
    }

    return { userId, branchId };
  }, []);

  const handlePusherEvent = useCallback(
    async event => {
      if (event?.eventName !== 'nfc_request') {
        return;
      }
      console.log('[WebPosNfc] Received nfc_request event:', event?.data);

      if (isBusyRef.current) {
        console.log('[WebPosNfc] Ignored: NFC modal already active');
        return;
      }

      let payload = null;
      try {
        payload =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch (e) {
        console.log('[WebPosNfc] Invalid JSON payload:', e);
        return;
      }

      if (!payload || payload.action !== 'OPEN_NFC_PAYMENT') {
        console.log('[WebPosNfc] Ignored: action mismatch', payload?.action);
        return;
      }

      const { userId: loggedInUserId, branchId: loggedInBranchId } =
        await getLoggedInIdentity();
      if (
        !loggedInUserId ||
        payload.mobile_user_id == null ||
        String(loggedInUserId) !== String(payload.mobile_user_id)
      ) {
        console.log(
          '[WebPosNfc] Ignored: user_id mismatch',
          loggedInUserId,
          payload?.mobile_user_id,
        );
        return;
      }

      if (
        !loggedInBranchId ||
        payload.branch_id == null ||
        String(loggedInBranchId) !== String(payload.branch_id)
      ) {
        console.log(
          '[WebPosNfc] Ignored: branch_id mismatch',
          loggedInBranchId,
          payload?.branch_id,
        );
        return;
      }

      const grandTotal = parseFloat(payload.grand_total);
      if (!grandTotal || grandTotal <= 0) {
        console.log('[WebPosNfc] Ignored: invalid grand_total', payload?.grand_total);
        return;
      }

      isBusyRef.current = true;
      setNfcRequest({
        branch_id: payload.branch_id,
        mobile_user_id: payload.mobile_user_id,
        order_total: payload.order_total ?? grandTotal,
        tip: payload.tip ?? 0,
        grand_total: grandTotal,
      });
    },
    [getLoggedInIdentity],
  );

  useEffect(() => {
    const devSub = DeviceEventEmitter.addListener(
      'POS_TABLE_SOCKET_EVENT',
      handlePusherEvent,
    );
    return () => {
      devSub.remove();
    };
  }, [handlePusherEvent]);

  useEffect(() => {
    let mounted = true;

    const ensurePusherSubscribed = async () => {
      try {
        const { userId: loggedInUserId } = await getLoggedInIdentity();
        if (!loggedInUserId || !mounted) {
          return;
        }

        const pusher = Pusher.getInstance();
        const state = pusher.connectionState;
        if (!state || state === 'DISCONNECTED' || state === 'DISCONNECTING') {
          try {
            await pusher.init({
              apiKey: PUSHER_API_KEY,
              cluster: PUSHER_CLUSTER,
            });
          } catch (e) {
            // Already initialized
          }
        }

        if (pusher.connectionState !== 'CONNECTED') {
          try {
            await pusher.connect();
          } catch (e) {
            // Ignore connect error; watchdog will retry
          }
        }

        if (!mounted) {
          return;
        }

        const existingOrdersChannel = pusher.channels?.get('orders');
        if (!existingOrdersChannel) {
          try {
            await pusher.subscribe({
              channelName: 'orders',
              onEvent: handlePusherEvent,
            });
            console.log('[WebPosNfc] Subscribed to Pusher channel: orders');
          } catch (e) {
            // Already subscribed
          }
        } else {
          existingOrdersChannel.onEvent = handlePusherEvent;
        }
      } catch (e) {
        // Ignore Pusher setup error
      }
    };

    ensurePusherSubscribed();
    const watchdog = setInterval(() => {
      if (mounted) {
        ensurePusherSubscribed();
      }
    }, 3000);

    return () => {
      mounted = false;
      clearInterval(watchdog);
    };
  }, [getLoggedInIdentity, handlePusherEvent, reduxUser]);

  const sendPaymentStatusPush = async (requestData, status) => {
    try {
      const bUrl = await resolveStripeBaseUrl();
      const formData = new FormData();
      formData.append('token', POS_TOKEN);
      formData.append('branch_id', String(requestData.branch_id ?? ''));
      formData.append('mobile_user_id', String(requestData.mobile_user_id ?? ''));
      formData.append('order_total', String(requestData.order_total ?? 0));
      formData.append('tip', String(requestData.tip ?? 0));
      formData.append('status', status);

      const res = await fetch(`${bUrl}/API/POS/send_payment_success_push.php`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
      });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch (e) {
        // Non-JSON response
      }

      if (status !== 'paid') {
        Toast.show('Payment cancelled.', Toast.SHORT);
        return;
      }

      if (res.ok && (data?.status === true || data?.status === 'true' || !data?.error)) {
        Toast.show(
          'Thank you! Payment successful and Web POS order confirmed.',
          Toast.LONG,
        );
        Alert.alert(
          'Thank You!',
          `Payment of €${Number(requestData.grand_total).toFixed(2)} received successfully. Your Web POS order has been placed!`,
        );
      } else {
        Alert.alert(
          'Payment Recorded',
          data?.message ||
            'NFC payment succeeded, but Web POS notification returned an error.',
        );
      }
    } catch (err) {
      if (status === 'paid') {
        Alert.alert(
          'Network Error',
          'NFC payment succeeded, but failed to notify Web POS server.',
        );
      }
    }
  };

  return (
    <TapToPayModal
      visible={Boolean(nfcRequest)}
      amount={nfcRequest ? Number(nfcRequest.grand_total).toFixed(2) : '0.00'}
      branchId={nfcRequest ? String(nfcRequest.branch_id ?? '') : ''}
      description={
        nfcRequest
          ? `Web POS NFC (Branch ${nfcRequest.branch_id})`
          : 'Web POS NFC'
      }
      onCancel={async () => {
        const currentReq = nfcRequest;
        setNfcRequest(null);
        isBusyRef.current = false;
        if (currentReq) {
          await sendPaymentStatusPush(currentReq, 'cancelled');
        }
      }}
      onSuccess={async () => {
        const currentReq = nfcRequest;
        setNfcRequest(null);
        isBusyRef.current = false;
        if (currentReq) {
          await sendPaymentStatusPush(currentReq, 'paid');
        }
      }}
    />
  );
};

export default WebPosNfcListener;
