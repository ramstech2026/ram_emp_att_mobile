import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Picker } from '@react-native-picker/picker';
import { CommonApi } from './Commonapi';
import DateTimePicker from '@react-native-community/datetimepicker'

export default function AttendanceScreen({ route, navigation }) {
  const { user, empType, previousBreakRemark } = route.params || {};

  const [photo, setPhoto] = useState(null);
  const [location, setLocation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);

  const isBreak = empType === 'BREAK_OUT';
  const isBreakIn = empType === 'BREAK_IN';
  const isLeave = empType === 'LEAVE';
  const isPermission = empType === 'PERMISSION';
  const isCheckInOrOut = empType === 'CHECK_IN' || empType === 'CHECK_OUT';

  const [breakType, setBreakType] = useState('');
  const [subType, setSubType] = useState('');
  const [cameraType, setCameraType] = useState(ImagePicker.CameraType.front);
  const [leaveType, setLeaveType] = useState('');

  // Permission state – using pickers for hour/minute/ampm
  const [permissionStartHour, setPermissionStartHour] = useState(10);
  const [permissionStartMinute, setPermissionStartMinute] = useState(0);
  const [permissionStartAmPm, setPermissionStartAmPm] = useState('AM');
  const [permissionEndHour, setPermissionEndHour] = useState(12);
  const [permissionEndMinute, setPermissionEndMinute] = useState(0);
  const [permissionEndAmPm, setPermissionEndAmPm] = useState('PM');
  const [permissionError, setPermissionError] = useState('');

  // Helper: convert 12‑hour picker values to total minutes since midnight
  const getTotalMinutes = (hour, minute, ampm) => {
    let hours24 = hour;
    if (ampm === 'PM' && hour !== 12) hours24 = hour + 12;
    if (ampm === 'AM' && hour === 12) hours24 = 0;
    return hours24 * 60 + minute;
  };

  // Validate permission times from picker state
  const validatePermissionTimes = () => {
    const startMinutes = getTotalMinutes(permissionStartHour, permissionStartMinute, permissionStartAmPm);
    const endMinutes = getTotalMinutes(permissionEndHour, permissionEndMinute, permissionEndAmPm);

    // Allowed window: 10:00 (600) to 21:00 (1260)
    if (startMinutes < 600 || startMinutes > 1260) {
      setPermissionError('Start time must be between 10:00 AM and 9:00 PM');
      return false;
    }
    if (endMinutes < 600 || endMinutes > 1260) {
      setPermissionError('End time must be between 10:00 AM and 9:00 PM');
      return false;
    }

    if (endMinutes <= startMinutes) {
      setPermissionError('End time must be after start time');
      return false;
    }

    const durationHours = (endMinutes - startMinutes) / 60;
    if (durationHours > 2) {
      setPermissionError('Permission duration cannot exceed 2 hours');
      return false;
    }

    setPermissionError('');
    return true;
  };

  // Re-validate whenever any picker changes
  useEffect(() => {
    validatePermissionTimes();
  }, [permissionStartHour, permissionStartMinute, permissionStartAmPm,
    permissionEndHour, permissionEndMinute, permissionEndAmPm]);

  // Reverse geocode
  const reverseGeocode = async (latitude, longitude) => {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'AttendanceApp/1.0' },
      });
      const data = await response.json();
      if (data && data.display_name) {
        return data.address.amenity || data.address.road || data.address.city || data.display_name;
      }
      return null;
    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return null;
    }
  };

  const fetchCurrentLocation = async (showAlert = false) => {
    setGettingLocation(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Permission to access location was denied');
      }

      let pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const { latitude, longitude } = pos.coords;
      const placeName = await reverseGeocode(latitude, longitude);

      const locationData = {
        latitude: latitude.toFixed(6),
        longitude: longitude.toFixed(6),
        formattedString: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
        placeName: placeName || null,
      };

      setLocation(locationData);
      return locationData;
    } catch (error) {
      if (showAlert) {
        Alert.alert('Location Error', error.message);
      }
      return null;
    } finally {
      setGettingLocation(false);
    }
  };

  // Auto-fetch location when screen loads
  useEffect(() => {
    fetchCurrentLocation();
  }, []);

  // Camera functions
  const openCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Camera access is required.');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.3,
      cameraType: cameraType,
    });

    if (!result.canceled) {
      setPhoto(result.assets[0]);
      await fetchCurrentLocation();
    }
  };

  const toggleCamera = () => {
    setCameraType(prev =>
      prev === ImagePicker.CameraType.front
        ? ImagePicker.CameraType.back
        : ImagePicker.CameraType.front
    );
  };

  // Format time from pickers for display / API
  const formatTimeFromPickers = (hour, minute, ampm) => {
    return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} ${ampm}`;
  };

  const submitAttendance = async () => {
    // Validation for Check-In/Out photo
    if (isCheckInOrOut && !photo) {
      Alert.alert('Error', 'Please take a photo for Check-In/Out');
      return;
    }

    // Validation for Break
    if (isBreak && breakType.trim() === '') {
      Alert.alert('Please select a reason for your break.');
      return;
    }

    // Validation for Leave
    if (isLeave && leaveType.trim() === '') {
      Alert.alert('Please select leave type (Week Off or Leave)');
      return;
    }

    // Permission validation
    if (isPermission) {
      if (!validatePermissionTimes()) {
        Alert.alert('Invalid Time Range', permissionError);
        return;
      }
    }

    setSubmitting(true);

    let currentLoc = location;
    if (!currentLoc) {
      currentLoc = await fetchCurrentLocation(true);
    }

    if (!currentLoc) {
      Alert.alert('Error', 'Location is required. Please enable GPS.');
      setSubmitting(false);
      return;
    }

    // Build FormData
    const formData = new FormData();
    formData.append('empId', user?.empId || 'unknown');
    formData.append('empName', user?.name || '');
    formData.append('contactNo', user?.mobile || '');
    formData.append(
      'location',
      currentLoc.placeName
        ? `${currentLoc.placeName}`
        : currentLoc.formattedString
    );

    formData.append('latitude', currentLoc.formattedString);
    formData.append('longitude', `${currentLoc.longitude}`);
    formData.append('empType', empType);
    formData.append('approvalPerson', 'Manager');
    formData.append('branch', user?.branch || 'Main');

    // Build empRemark based on type
    let finalRemark = '';
    if (empType === 'BREAK_IN' && previousBreakRemark) {
      finalRemark = previousBreakRemark;
    } else if (empType === 'BREAK_OUT') {
      finalRemark = breakType === 'OFFICE' && subType ? `${breakType} - ${subType}` : breakType;
    } else if (empType === 'LEAVE') {
      finalRemark = leaveType;
    }
    formData.append('empRemark', finalRemark);

    // Optional: If your backend expects separate permissionIn / permissionOut fields, uncomment these:
    if (isPermission) {
      formData.append('permissionIn', formatTimeFromPickers(permissionStartHour, permissionStartMinute, permissionStartAmPm));
      formData.append('permissionOut', formatTimeFromPickers(permissionEndHour, permissionEndMinute, permissionEndAmPm));
    }

    if (photo) {
      const uriParts = photo.uri.split('.');
      let fileType = uriParts[uriParts.length - 1].toLowerCase();

      // Force unsupported formats to jpg
      if (fileType === 'bmp' || fileType === 'heic') {
        fileType = 'jpg';
      }

      formData.append('image', {
        uri: Platform.OS === 'android' ? photo.uri : photo.uri.replace('file://', ''),
        name: `photo_${Date.now()}.${fileType}`,
        type: fileType === 'jpg' ? 'image/jpeg' : `image/${fileType}`,
      });
    }

    try {
      const response = await fetch(`${CommonApi()}/api/attendanceReport/save`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const now = new Date();
        const formattedDate = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
        const formattedTime = now.toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        const formattedDateTime = `${formattedDate} ${formattedTime}`;

        Alert.alert(
          "Success",
          `${empType.replace('_', ' ')} submitted successfully!\nDate & Time: ${formattedDateTime}`,
          [
            {
              text: "OK",
              onPress: () => {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'Login' }],
                });
              },
            },
          ]
        );
      } else {
        if (response.status === 405) {
          Alert.alert(
            'Error 405',
            'Method Not Allowed. Please verify that your Java backend has @PostMapping for this endpoint.'
          );
        } else {
          Alert.alert(
            'Submission Failed',
            `Server Error: ${response.status}. Please try again.`
          );
          console.log(response);
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Network error. Ensure server is running and on the same Wi-Fi.');
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{empType?.replace('_', ' ')}</Text>
        <Text style={styles.headerSubtitle}>{user?.name}</Text>
      </View>

      <View style={styles.section}>
        {/* LEAVE SECTION */}
        {isLeave && (
          <View style={styles.remarkBox}>
            <Text style={styles.label}>Select Leave Type</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={leaveType}
                mode="dropdown"
                style={{ height: 50, width: '100%' }}
                dropdownIconColor="#4d027f"
                onValueChange={(itemValue) => setLeaveType(itemValue)}
              >
                <Picker.Item label="-- Select --" value="" />
                <Picker.Item label="Week Off" value="WEEKLY_OFF" />
                <Picker.Item label="First Half" value="FRIST_HALF" />
                <Picker.Item label="Second Half" value="SECOND_HALF" />
                <Picker.Item label="Leave" value="LEAVE" />
              </Picker>
            </View>
            {leaveType !== '' && (
              <Text style={{ marginTop: 10, color: '#4d027f' }}>
                Selected: {leaveType}
              </Text>
            )}
          </View>
        )}

        {/* BREAK IN - Show previous break remark */}
        {isBreakIn && previousBreakRemark && (
          <View style={styles.remarkBox}>
            <Text style={styles.label}>Break (from last BREAK_OUT):</Text>
            <Text style={styles.remarkValue}>{previousBreakRemark}</Text>
          </View>
        )}

        {/* BREAK OUT - Break type selection */}
        {isBreak && (
          <>
            <Text style={styles.label}>Select Break Type</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={breakType}
                onValueChange={(itemValue) => {
                  setBreakType(itemValue);
                  setSubType('');
                }}
              >
                <Picker.Item label="-- Select --" value="" />
                <Picker.Item label="Personal" value="PERSONAL" />
                <Picker.Item label="Lunch" value="LUNCH" />
                <Picker.Item label="Office" value="OFFICE" />
              </Picker>
            </View>

            {breakType === 'OFFICE' && (
              <>
                <Text style={styles.label}>Select Office Reason</Text>
                <View style={styles.pickerContainer}>
                  <Picker
                    selectedValue={subType}
                    onValueChange={(itemValue) => setSubType(itemValue)}
                  >
                    <Picker.Item label="-- Select --" value="" />
                    <Picker.Item label="Bank" value="BANK" />
                    <Picker.Item label="Transport" value="TRANSPORT" />
                    <Picker.Item label="Purchase" value="PURCHASE" />
                    <Picker.Item label="Other" value="OTHER" />
                  </Picker>
                </View>
              </>
            )}

            {breakType !== '' && (
              <Text style={{ marginTop: 10, color: '#4d027f' }}>
                Selected: {breakType} {subType ? `- ${subType}` : ''}
              </Text>
            )}
          </>
        )}

        {/* CAMERA BUTTON – only for Check‑In/Out */}
        {!isBreak && !isBreakIn && !isLeave && !isPermission && (
          <TouchableOpacity
            style={styles.cameraButton}
            onPress={openCamera}
            onLongPress={toggleCamera}
          >
            <Text style={styles.buttonText}>
              {cameraType === ImagePicker.CameraType.front ? '📱' : '📷'} Take Photo
            </Text>
          </TouchableOpacity>
        )}

        {/* PERMISSION SECTION – Pickers for times, no photo */}
        {isPermission && (
          <View style={styles.remarkBox}>
            <Text style={styles.label}>Select Permission Time (Max 2 hours)</Text>
            <Text style={styles.subLabel}>Allowed time: 10:00 AM – 9:00 PM</Text>

            {/* Start Time Pickers */}
            <Text style={styles.timeLabel}>Start Time</Text>
            <View style={styles.timePickerRow}>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionStartHour}
                  onValueChange={(itemValue) => setPermissionStartHour(itemValue)}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                    <Picker.Item key={h} label={h.toString().padStart(2, '0')} value={h} />
                  ))}
                </Picker>
              </View>
              <Text style={styles.timeColon}>:</Text>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionStartMinute}
                  onValueChange={(itemValue) => setPermissionStartMinute(itemValue)}
                >
                  {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                    <Picker.Item key={m} label={m.toString().padStart(2, '0')} value={m} />
                  ))}
                </Picker>
              </View>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionStartAmPm}
                  onValueChange={(itemValue) => setPermissionStartAmPm(itemValue)}
                >
                  <Picker.Item label="AM" value="AM" />
                  <Picker.Item label="PM" value="PM" />
                </Picker>
              </View>
            </View>

            {/* End Time Pickers */}
            <Text style={styles.timeLabel}>End Time</Text>
            <View style={styles.timePickerRow}>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionEndHour}
                  onValueChange={(itemValue) => setPermissionEndHour(itemValue)}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                    <Picker.Item key={h} label={h.toString().padStart(2, '0')} value={h} />
                  ))}
                </Picker>
              </View>
              <Text style={styles.timeColon}>:</Text>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionEndMinute}
                  onValueChange={(itemValue) => setPermissionEndMinute(itemValue)}
                >
                  {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                    <Picker.Item key={m} label={m.toString().padStart(2, '0')} value={m} />
                  ))}
                </Picker>
              </View>
              <View style={styles.pickerSmall}>
                <Picker
                  selectedValue={permissionEndAmPm}
                  onValueChange={(itemValue) => setPermissionEndAmPm(itemValue)}
                >
                  <Picker.Item label="AM" value="AM" />
                  <Picker.Item label="PM" value="PM" />
                </Picker>
              </View>
            </View>

            {permissionError !== '' && <Text style={styles.errorText}>{permissionError}</Text>}
            {!permissionError && permissionStartHour && permissionEndHour && (
              <Text style={styles.successText}>
                Selected: {formatTimeFromPickers(permissionStartHour, permissionStartMinute, permissionStartAmPm)} –{' '}
                {formatTimeFromPickers(permissionEndHour, permissionEndMinute, permissionEndAmPm)}
              </Text>
            )}
          </View>
        )}

        {/* Photo Preview */}
        {photo && (
          <View style={styles.previewContainer}>
            <Image source={{ uri: photo.uri }} style={styles.previewImage} />
          </View>
        )}

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.disabledButton]}
          onPress={submitAttendance}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Submit Attendance</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { backgroundColor: '#4d027f', padding: 30, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  headerSubtitle: { color: '#cbd5e1', fontSize: 14, marginTop: 5 },
  section: { padding: 20 },
  label: { fontSize: 16, fontWeight: '600', color: '#1e3a8a', marginBottom: 8 },
  cameraButton: { backgroundColor: '#4d027f', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  toggleCameraButton: { backgroundColor: '#e2e8f0', padding: 10, borderRadius: 8, alignItems: 'center', marginBottom: 15 },
  toggleCameraText: { color: '#4d027f', fontWeight: '500' },
  submitButton: { backgroundColor: '#10b981', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  previewContainer: { alignItems: 'center', marginVertical: 15 },
  previewImage: { width: 220, height: 220, borderRadius: 10 },
  removePhotoButton: { marginTop: 8, padding: 6, backgroundColor: '#fee2e2', borderRadius: 20 },
  removePhotoText: { color: '#dc2626', fontSize: 12 },
  disabledButton: { opacity: 0.5 },
  pickerContainer: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, marginBottom: 15, height: 50, overflow: 'hidden', justifyContent: 'center', backgroundColor: '#fff' },
  remarkBox: { backgroundColor: 'white', borderRadius: 12, padding: 15, marginBottom: 20, borderLeftWidth: 4, borderLeftColor: '#4d027f', elevation: 2 },
  remarkValue: { fontSize: 14, color: '#333' },
  timeLabel: { fontSize: 14, fontWeight: '500', marginTop: 8, marginBottom: 4, color: '#1e3a8a' },
  timePickerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  pickerSmall: { flex: 1, borderWidth: 1, height: 50, justifyContent: 'center', borderColor: '#e2e8f0', borderRadius: 8, backgroundColor: '#fff', marginHorizontal: 2 },
  timeColon: { fontSize: 18, fontWeight: 'bold', marginHorizontal: 5 },
  subLabel: { fontSize: 12, color: '#6b7280', marginBottom: 12 },
  errorText: { color: '#dc2626', marginTop: 8 },
  successText: { color: '#10b981', marginTop: 8 },
});