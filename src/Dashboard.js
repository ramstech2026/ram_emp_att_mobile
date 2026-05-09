import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { CommonApi } from './Commonapi';

// Helper component
const DetailRow = ({ label, value }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}:</Text>
    <Text style={styles.detailValue}>{value || 'N/A'}</Text>
  </View>
);

export default function Dashboard({ route, navigation }) {
  const { user = {} } = route.params || {};

  const [currentStatus, setCurrentStatus] = useState('NONE');
  const [loading, setLoading] = useState(true);
  const [approvalStatus, setApprovalStatus] = useState(null);
  const [lastRemark, setLastRemark] = useState(null);
  const [hasTakenPermission, setHasTakenPermission] = useState(false);

  useEffect(() => {
    fetchAttendanceStatus();

    const unsubscribe = navigation.addListener('focus', () => {
      fetchAttendanceStatus();
    });

    return unsubscribe;
  }, [navigation]);
  const fetchAttendanceStatus = async () => {
    if (!user.mobile) return;

    try {
      setLoading(true);
      const response = await fetch(
        `${CommonApi()}/api/attendanceReport/byContact?contactNo=${user.mobile}`
      );
      const data = await response.json();

      if (data && data.length > 0) {
        const today = new Date().toISOString().split('T')[0];

        // 1. Check if permission was taken today
        const permissionToday = data.find(item =>
          item.type === 'PERMISSION' && item.approvalDateTime.startsWith(today)
        );
        setHasTakenPermission(!!permissionToday);

        // 2. Find the "Main" status (Ignoring PERMISSION for the state machine)
        const mainStatusEntry = [...data].reverse().find(
          item =>
            item.type === 'CHECK_IN' ||
            item.type === 'CHECK_OUT' ||
            item.type === 'LEAVE' ||
            item.type === 'BREAK_IN' ||
            item.type === 'BREAK_OUT'
        );

        const lastEntry = data[data.length - 1];

        // If no main status (Check-In/Out) is found, it means they only did Permission or nothing.
        // Set to 'NONE' so Check-In is visible.
        setCurrentStatus(mainStatusEntry ? mainStatusEntry.type : 'NONE');

        setApprovalStatus(lastEntry.approvalStatus);
        setLastRemark(lastEntry.remark);

      } else {
        setCurrentStatus('NONE');
        setApprovalStatus(null);
        setHasTakenPermission(false);
      }
    } catch (error) {
      console.error('Error fetching status:', error);
      setCurrentStatus('NONE');
    } finally {
      setLoading(false);
    }
  };
  const handleAction = async (type) => {
    let extraParams = {};

    if (type === 'BREAK_IN') {
      try {
        const res = await fetch(
          `${CommonApi()}/api/attendanceReport/byContact?contactNo=${user.mobile}`
        );
        const data = await res.json();
        const lastBreakOut = [...data]
          .reverse()
          .find((entry) => entry.type === 'BREAK_OUT');
        if (lastBreakOut?.remark) {
          extraParams.previousBreakRemark = lastBreakOut.remark;
        }
      } catch (err) {
        console.warn('Could not fetch last remark', err);
      }
    }

    navigation.navigate('Attendance', {
      user,
      empType: type,
      ...extraParams,
    });
  };
  const renderActionButtons = () => {
    // 1. LOCK CONDITION
    if (approvalStatus === 'Complete') {
      return (
        <View style={styles.disabledContainer}>
          <TouchableOpacity onPress={() => navigation.replace('Login')}>
            <Text style={styles.disabledText}>
              ⛔ Attendance is Locked (Approval Complete)
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (lastRemark === 'WEEKLY_OFF' || lastRemark === 'LEAVE' || lastRemark === 'SECOND_HALF') {
      return (
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => navigation.replace('Login')}
        >
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      );
    }

    // ✅ Half‑day logic (FRIST_HALF)
    if (lastRemark === 'FRIST_HALF') {
      return (
        <TouchableOpacity
          style={styles.nextButton}
          onPress={() => handleAction('CHECK_IN')}
        >
          <Text style={styles.buttonText}>Check In →</Text>
        </TouchableOpacity>
      );
    }

    // 2. END OF DAY / SIGN OUT LOGIC
    const isEndOfDay = ['WEEKLY_OFF', 'LEAVE', 'SECOND_HALF'].includes(lastRemark);
    if (isEndOfDay || currentStatus === 'CHECK_OUT') {
      return (
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => navigation.replace('Login')}
        >
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      );
    }

    // 3. MAIN DYNAMIC FLOW
    switch (currentStatus) {
      case 'NONE':
      case 'FRIST_HALF':
        return (
          <View style={{ width: '100%', padding: 10 }}>
            {/* Always show Check In at start, even if Permission is used */}
            <ActionButton label="Check In →" color="#4d027f" action="CHECK_IN" />

            {!hasTakenPermission ? (
              <ActionButton label="Permission →" color="#b683d8" action="PERMISSION" style={{ marginTop: 10 }} />
            ) : (
              <View style={[styles.infoBox, { marginTop: 10 }]}>
                <Text style={styles.successText}>Today's Permission Used ✅</Text>
              </View>
            )}

            <ActionButton label="LEAVE →" color="#1cb7cb" action="LEAVE" style={{ marginTop: 10 }} />
          </View>
        );

      case 'CHECK_IN':
      case 'BREAK_IN':
        return (
          <View style={{ width: '100%', padding: 10 }} >
            <ActionButton label="Break Out →" color="#4d027f" action="BREAK_OUT" />

            {!hasTakenPermission ? (
              <ActionButton
                label="Permission →"
                color="#b683d8"
                action="PERMISSION"
                style={{ marginTop: 10 }}
              />
            ) : (
              <View style={[styles.infoBox, { marginTop: 10 }]}>
                <Text style={styles.successText}>Today's Permission Used ✅</Text>
              </View>
            )}
            <ActionButton
              label="Check Out →"
              color="#e74c3c"
              action="CHECK_OUT"
              style={{ marginTop: 10 }}
            />
            <ActionButton label="LEAVE →" color="#1cb7cb" action="LEAVE" style={{ marginTop: 10 }} />

          </View>
        );

      case 'BREAK_OUT':
        return (
          <View style={{ width: '100%', padding: 10 }}>
            <ActionButton label="Break In →" color="#4d027f" action="BREAK_IN" />
          </View>
        );

      default:
        return null;
    }
  };
  const ActionButton = ({ label, color, action, style }) => (
    <TouchableOpacity
      style={[styles.nextButton, { backgroundColor: color }, style]}
      onPress={() => handleAction(action)}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );


  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#4d027f" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <Text style={styles.welcomeText}>Welcome,</Text>
          <Text style={styles.userName}>{user.name || 'User'}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{user.branch || 'Main'} Branch</Text>
          </View>
        </View>

        <View style={styles.profileCard}>
          <Text style={styles.sectionTitle}>Profile Information</Text>
          <DetailRow label="Mobile" value={user.mobile} />
          <DetailRow label="EmpId" value={user.empId} />

          <DetailRow label="Area" value={user.area} />
          <DetailRow label="City" value={user.city} />
          <DetailRow label="Pincode" value={user.pincode} />
          <DetailRow
            label="Address"
            value={`${user.dno || ''} ${user.street1 || ''}`.trim()}
          />
          {/* <View style={styles.coordinatesContainer}>
            <Text style={styles.coordLabel}>Lat: {user.latitude || '0.0'}</Text>
            <Text style={styles.coordLabel}>Long: {user.longitude || '0.0'}</Text>
          </View> */}
          <View style={styles.statusContainer}>

            <Text style={styles.statusLabel}>Current Status:</Text>
            <Text
              style={[
                styles.statusValue,
                approvalStatus === 'Complete' && styles.statusLocked,
                currentStatus === 'CHECK_IN' && styles.statusCheckIn,
                currentStatus === 'BREAK_OUT' && styles.statusBreakOut,
                currentStatus === 'BREAK_IN' && styles.statusBreakIn,
                currentStatus === 'CHECK_OUT' && styles.statusCheckOut,
                currentStatus === 'NONE' && styles.statusNone,
              ]}
            >
              {approvalStatus === 'Complete'
                ? 'LOCKED (Approved)'
                : currentStatus === 'NONE'
                  ? 'NOT CHECKED IN'
                  : currentStatus}
            </Text>
            {handleAction == 'LEAVE' || currentStatus == 'LEAVE' && (
              <Text style={[styles.statusValue, { color: '#c862e1ff', backgroundColor: '#f3d2b0ff' }]}>
                {lastRemark ? lastRemark : 'N/A'}
              </Text>
            )}
          </View>
        </View>



        <View style={styles.buttonContainer}>{renderActionButtons()}</View>
      </ScrollView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5ff' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContainer: { flexGrow: 1, padding: 20 },
  header: { marginBottom: 20, borderColor: '#4d027f', borderWidth: 1, borderRadius: 10, padding: 10, backgroundColor: '#fff' },
  welcomeText: { fontSize: 16, color: '#666' },
  userName: { fontSize: 26, fontWeight: 'bold', color: '#232ecaff' },
  badge: {
    backgroundColor: '#e8f5e9',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 5
  },
  badgeText: { color: '#4d027f', fontWeight: '600', fontSize: 12 },
  profileCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    marginBottom: 25,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#333' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  detailLabel: { color: '#777', fontWeight: '500' },
  detailValue: { color: '#333', fontWeight: '600', textAlign: 'right', flex: 1, marginLeft: 10 },
  coordinatesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eee'
  },
  statusValue: {
    fontWeight: 'bold',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,

  },
  coordLabel: { fontSize: 12, color: '#999', fontStyle: 'italic' },
  statusContainer: {
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusLabel: { fontSize: 16, fontWeight: '600', color: '#333' },
  statusValue: { fontSize: 14, fontWeight: 'bold', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  statusCheckIn: { backgroundColor: '#4d027f', color: 'white' },
  statusBreakOut: { backgroundColor: '#4d027f', color: 'white' },
  statusBreakIn: { backgroundColor: '#4d027f', color: 'white' },
  statusCheckOut: { backgroundColor: '#4d027f', color: 'white' },
  statusNone: { backgroundColor: '#9E9E9E', color: 'white' },
  statusLocked: { backgroundColor: '#6c757d', color: 'white' }, // ✅ ADD THIS STYLE
  disabledContainer: { // ✅ ADD THIS STYLE
    backgroundColor: '#7c22ebff',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ccc',
  },
  disabledText: { // ✅ ADD THIS STYLE
    color: '#999',
    fontSize: 14,
    fontWeight: '600',
  },
  buttonContainer: { gap: 8 },
  nextButton: { backgroundColor: '#4d027f', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  logoutButton: { paddingVertical: 15, alignItems: 'center', marginTop: 10 },
  logoutText: { color: '#e74c3c', fontSize: 16, fontWeight: '600' },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },

});