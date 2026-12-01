import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import {Colors} from '../../../important/Colors';
import {moderateScale, scale, verticalScale} from 'react-native-size-matters';
import {PoppinsFont} from '../../Constants/fonts';
import Body from '../../Components/body/Body';
import TextHeader from '../../Components/headers/TextHeader';
import {useFocusEffect} from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSelector} from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-simple-toast';

const {width} = Dimensions.get('screen');

// ─── Helpers ───────────────────────────────────────────────────────────────────

const pad = n => String(n).padStart(2, '0');

/** Returns seconds as "HH:MM:SS" */
const formatDuration = totalSeconds => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

/** Returns Date as "09:30 AM" */
const formatTime = date => {
  const h = date.getHours();
  const m = date.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${pad(h % 12 || 12)}:${pad(m)} ${ampm}`;
};

/** Returns Date as "Wed, 26 Nov 2026" */
const formatDate = date =>
  date.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

/** Returns Date as API-required "YYYY-MM-DD HH:MM:SS" */
const toApiDateTime = date => {
  const yr = date.getFullYear();
  const mo = pad(date.getMonth() + 1);
  const dy = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yr}-${mo}-${dy} ${hh}:${mm}:${ss}`;
};

// ─── Main Component ────────────────────────────────────────────────────────────

const ShiftManagement = ({navigation}) => {
  const user = useSelector(state => state.auth?.userDetails);
  const riderId = user?.id;

  const [isClockedIn, setIsClockedIn] = useState(false);
  const [clockInTime, setClockInTime] = useState(null); // Date object
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  // Shift history list – each entry: {id, date, clockIn, clockOut, duration}
  const [shiftHistory, setShiftHistory] = useState([]);

  const intervalRef = useRef(null);

  // Show tab bar on focus
  useFocusEffect(
    useCallback(() => {
      navigation.getParent()?.setOptions({
        tabBarStyle: {display: 'flex', backgroundColor: Colors.primary},
        swipeEnabled: true,
      });
    }, []),
  );

  // Live timer
  useEffect(() => {
    if (isClockedIn) {
      intervalRef.current = setInterval(
        () => setElapsedSeconds(prev => prev + 1),
        1000,
      );
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [isClockedIn]);

  // ── API: Clock In ────────────────────────────────────────────────────────────
  const handleClockIn = async () => {
    if (!riderId) {
      Alert.alert('Error', 'Rider ID not found. Please login again.');
      return;
    }
    setLoading(true);
    const now = new Date();
    try {
      var myHeaders = new Headers();
      myHeaders.append('Authorization', 'Bearer 9H$7sT#kP%265A@N*3L6X8Y2Z1W!V0UQJRB');

      var formdata = new FormData();
      formdata.append('check_in_time', toApiDateTime(now));

      var requestOptions = {
        method: 'POST',
        headers: myHeaders,
        body: formdata,
        redirect: 'follow',
      };

      const baseUrl = await AsyncStorage.getItem('baseUrl');
      const response = await fetch(`${baseUrl}mark-attendance/${riderId}`, requestOptions);

      const result = await response.json();
      console.log('Clock In Response:', JSON.stringify(result));

      if (response.ok && !result?.error) {
        setClockInTime(now);
        setElapsedSeconds(0);
        setIsClockedIn(true);
        Toast.show('Clocked In Successfully!', Toast.SHORT);
      } else {
        Alert.alert('Error', result?.error?.message || 'Clock In failed. Please try again.');
      }
    } catch (error) {
      console.log('Clock In Error:', error);
      Alert.alert('Network Error', 'Could not connect to server. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  // ── API: Clock Out ───────────────────────────────────────────────────────────
  const confirmClockOut = () => {
    Alert.alert(
      'Clock Out',
      `Shift Duration: ${formatDuration(elapsedSeconds)}\nAre you sure you want to clock out?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Clock Out', style: 'destructive', onPress: performClockOut},
      ],
    );
  };

  const performClockOut = async () => {
    if (!riderId) return;
    setLoading(true);
    const now = new Date();
    try {
      var myHeaders = new Headers();
      myHeaders.append('Authorization', 'Bearer 9H$7sT#kP%265A@N*3L6X8Y2Z1W!V0UQJRB');

      var formdata = new FormData();
      formdata.append('check_in_time', toApiDateTime(clockInTime));
      formdata.append('check_out_time', toApiDateTime(now));

      var requestOptions = {
        method: 'POST',
        headers: myHeaders,
        body: formdata,
        redirect: 'follow',
      };

      const baseUrl = await AsyncStorage.getItem('baseUrl');
      const response = await fetch(`${baseUrl}mark-attendance/${riderId}`, requestOptions);

      const result = await response.json();
      console.log('Clock Out Response:', JSON.stringify(result));

      if (response.ok && !result?.error) {
        // Save to local history
        const newEntry = {
          id: Date.now().toString(),
          date: clockInTime,
          clockIn: clockInTime,
          clockOut: now,
          duration: elapsedSeconds,
        };
        setShiftHistory(prev => [newEntry, ...prev]);

        setIsClockedIn(false);
        setClockInTime(null);
        setElapsedSeconds(0);
        Toast.show('Clocked Out Successfully!', Toast.SHORT);
      } else {
        Alert.alert('Error', result?.error?.message || 'Clock Out failed. Please try again.');
      }
    } catch (error) {
      console.log('Clock Out Error:', error);
      Alert.alert('Network Error', 'Could not connect to server. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  // ── Summary Stats ────────────────────────────────────────────────────────────
  const totalThisWeek = shiftHistory
    .filter(s => (Date.now() - s.date.getTime()) / 86400000 < 7)
    .reduce((acc, s) => acc + s.duration, 0);

  const avgShift =
    shiftHistory.length > 0
      ? shiftHistory.reduce((a, s) => a + s.duration, 0) / shiftHistory.length
      : 0;

  // ── Render shift history row ─────────────────────────────────────────────────
  const renderHistoryItem = item => (
    <View key={item.id} style={styles.historyCard}>
      {/* Date Badge */}
      <View style={styles.historyBadge}>
        <Text style={styles.historyBadgeNum}>{item.date.getDate()}</Text>
        <Text style={styles.historyBadgeMon}>
          {item.date.toLocaleString('en-PK', {month: 'short'})}
        </Text>
      </View>

      {/* Times */}
      <View style={styles.historyMid}>
        <Text style={styles.historyDay}>
          {item.date.toLocaleString('en-PK', {weekday: 'long'})}
        </Text>
        <View style={styles.historyTimeRow}>
          <MaterialCommunityIcons name="login" size={12} color="#4CAF50" />
          <Text style={styles.historyTimeText}> {formatTime(item.clockIn)}</Text>
          <Text style={styles.historyTimeSep}>  →  </Text>
          <MaterialCommunityIcons name="logout" size={12} color={Colors.secondary} />
          <Text style={styles.historyTimeText}> {formatTime(item.clockOut)}</Text>
        </View>
      </View>

      {/* Duration */}
      <View style={styles.historyRight}>
        <Text style={styles.historyHrs}>
          {(item.duration / 3600).toFixed(1)}h
        </Text>
        <Text style={styles.historyDurLabel}>worked</Text>
      </View>
    </View>
  );

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <Body>
      <TextHeader title={'Shift Management'} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}>

        {/* ── Status Banner ──────────────────────────────────────────────── */}
        <View
          style={[
            styles.statusBanner,
            {backgroundColor: isClockedIn ? '#E8F5E9' : '#FFF3E0'},
          ]}>
          <View
            style={[
              styles.statusDot,
              {backgroundColor: isClockedIn ? '#4CAF50' : Colors.primary},
            ]}
          />
          <Text
            style={[
              styles.statusText,
              {color: isClockedIn ? '#2E7D32' : '#E65100'},
            ]}>
            {isClockedIn ? 'Currently On Shift' : 'Off Shift'}
          </Text>
        </View>

        {/* ── Rider Info Card ────────────────────────────────────────────── */}
        <View style={styles.riderCard}>
          <View style={styles.avatarCircle}>
            <MaterialCommunityIcons
              name="account"
              size={30}
              color={Colors.white}
            />
          </View>
          <View style={{marginLeft: scale(12), flex: 1}}>
            <Text style={styles.riderName}>{user?.name || 'Rider'}</Text>
            <Text style={styles.riderRole}>Delivery Rider  •  ID: {riderId}</Text>
            <Text style={styles.riderDate}>{formatDate(new Date())}</Text>
          </View>
          {/* Online/Offline pill */}
          <View
            style={[
              styles.onlinePill,
              {backgroundColor: isClockedIn ? '#4CAF50' : Colors.textLighestGrey},
            ]}>
            <Text style={styles.onlinePillText}>
              {isClockedIn ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>

        {/* ── Live Timer Card ────────────────────────────────────────────── */}
        <View style={styles.timerCard}>
          <Text style={styles.timerLabel}>
            {isClockedIn ? 'Current Shift Duration' : 'No Active Shift'}
          </Text>

          {/* Big Clock */}
          <View style={styles.clockFace}>
            <Text style={styles.timerValue}>{formatDuration(elapsedSeconds)}</Text>
          </View>

          {isClockedIn && clockInTime && (
            <View style={styles.clockedSinceRow}>
              <MaterialCommunityIcons
                name="clock-outline"
                size={14}
                color={Colors.grey}
              />
              <Text style={styles.clockedSinceText}>
                {' '}Clocked in at {formatTime(clockInTime)}
              </Text>
            </View>
          )}

          {/* Clock In / Clock Out Button */}
          <TouchableOpacity
            style={[
              styles.clockBtn,
              {
                backgroundColor: loading
                  ? Colors.textLighestGrey
                  : isClockedIn
                  ? Colors.secondary
                  : Colors.primary,
              },
            ]}
            activeOpacity={0.85}
            disabled={loading}
            onPress={isClockedIn ? confirmClockOut : handleClockIn}>
            {loading ? (
              <ActivityIndicator color="white" size="small" />
            ) : (
              <>
                <MaterialCommunityIcons
                  name={isClockedIn ? 'logout' : 'login'}
                  size={22}
                  color="white"
                  style={{marginRight: scale(8)}}
                />
                <Text style={styles.clockBtnText}>
                  {isClockedIn ? 'Clock Out' : 'Clock In'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* API endpoint hint */}
          <Text style={styles.apiHint}>
            POST  mark-attendance/{riderId}
          </Text>
        </View>



        <View style={{height: verticalScale(24)}} />
      </ScrollView>
    </Body>
  );
};

export default ShiftManagement;

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: scale(16),
    paddingTop: verticalScale(14),
  },

  // Status Banner
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(14),
    paddingVertical: verticalScale(8),
    borderRadius: scale(10),
    marginBottom: verticalScale(12),
  },
  statusDot: {
    width: scale(9),
    height: scale(9),
    borderRadius: scale(5),
    marginRight: scale(8),
  },
  statusText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(12),
  },

  // Rider Card
  riderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: scale(14),
    padding: scale(14),
    marginBottom: verticalScale(14),
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  avatarCircle: {
    width: scale(50),
    height: scale(50),
    borderRadius: scale(25),
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderName: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: moderateScale(14),
    color: Colors.black,
  },
  riderRole: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(11),
    color: Colors.grey,
  },
  riderDate: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(10),
    color: Colors.textLighestGrey,
    marginTop: 2,
  },
  onlinePill: {
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(4),
    borderRadius: scale(20),
    marginLeft: scale(8),
  },
  onlinePillText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(10),
    color: Colors.white,
  },

  // Timer Card
  timerCard: {
    backgroundColor: Colors.white,
    borderRadius: scale(16),
    paddingVertical: verticalScale(20),
    paddingHorizontal: scale(20),
    alignItems: 'center',
    marginBottom: verticalScale(14),
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  timerLabel: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(12),
    color: Colors.grey,
    marginBottom: verticalScale(10),
  },
  clockFace: {
    backgroundColor: '#F9F9F9',
    borderRadius: scale(16),
    paddingHorizontal: scale(28),
    paddingVertical: verticalScale(14),
    marginBottom: verticalScale(6),
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  timerValue: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: moderateScale(42),
    color: Colors.black,
    letterSpacing: 3,
  },
  clockedSinceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: verticalScale(4),
  },
  clockedSinceText: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(11),
    color: Colors.grey,
  },
  clockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: verticalScale(16),
    paddingVertical: verticalScale(13),
    paddingHorizontal: scale(40),
    borderRadius: scale(50),
    minWidth: width * 0.55,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  clockBtnText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(15),
    color: 'white',
  },
  apiHint: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(9),
    color: Colors.textLighestGrey,
    marginTop: verticalScale(10),
    letterSpacing: 0.3,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: verticalScale(18),
    gap: scale(8),
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: scale(12),
    padding: scale(10),
    alignItems: 'center',
    borderTopWidth: scale(3),
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.07,
    shadowRadius: 4,
  },
  statValue: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: moderateScale(16),
    color: Colors.black,
    marginTop: verticalScale(4),
  },
  statLabel: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(10),
    color: Colors.grey,
    textAlign: 'center',
  },

  // Section Header
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: verticalScale(10),
  },
  sectionTitle: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(14),
    color: Colors.black,
  },

  // History Card
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: scale(12),
    padding: scale(12),
    marginBottom: verticalScale(10),
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.07,
    shadowRadius: 4,
  },
  historyBadge: {
    width: scale(44),
    height: scale(44),
    borderRadius: scale(10),
    backgroundColor: '#FFF3E0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scale(12),
  },
  historyBadgeNum: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: moderateScale(15),
    color: Colors.primary,
    lineHeight: moderateScale(17),
  },
  historyBadgeMon: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(9),
    color: Colors.primary,
  },
  historyMid: {flex: 1},
  historyDay: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(12),
    color: Colors.black,
    marginBottom: verticalScale(3),
  },
  historyTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyTimeText: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(11),
    color: Colors.grey,
  },
  historyTimeSep: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(11),
    color: Colors.textLighestGrey,
  },
  historyRight: {
    alignItems: 'center',
    marginLeft: scale(8),
  },
  historyHrs: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: moderateScale(16),
    color: Colors.primary,
  },
  historyDurLabel: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(9),
    color: Colors.grey,
  },

  // Empty
  emptyHistory: {
    alignItems: 'center',
    paddingVertical: verticalScale(32),
  },
  emptyText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: moderateScale(13),
    color: Colors.textLighestGrey,
    marginTop: verticalScale(10),
  },
  emptySubText: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: moderateScale(11),
    color: Colors.textLighestGrey,
    marginTop: verticalScale(4),
  },
});
