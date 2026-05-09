import React, { useState } from 'react';
import {
  StyleSheet, Text, View, TextInput,
  TouchableOpacity, Alert, ActivityIndicator, Image
} from 'react-native';
import { CommonApi } from './Commonapi';
export default function Login({ navigation }) {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);

  const handleLogin = async () => {
    if (phone.length !== 10) {
      Alert.alert("Error", "Please enter 10 digit number");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${CommonApi()}/api/EmployeeForm/address/${phone}`

      );

      const data = await response.json();

      console.log("Status:", response.status);
      console.log("Data:", data);

      if (response.ok && data && data.length > 0) {
        navigation.navigate("Dashboard", { user: data[0] });
      } else {
        Alert.alert("Failed", "Employee not found!");
      }

    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Backend not connected.");
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneChange = async (text) => {
    setPhone(text);

    if (text.length >= 2) { // avoid too many API calls
      try {
        const response = await fetch(

          `${CommonApi()}/api/employee-form/mobile/autocomplete?mobile=${text}`
        );

        const data = await response.json();
        setSuggestions(data);
      } catch (error) {
        console.error("Error fetching suggestions:", error);
      }
    } else {
      setSuggestions([]);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require('../assets/rams-icon.png')} style={styles.logo} />
      <Text style={styles.brandName}>RAMS RETAIL</Text>
      <Text style={styles.title}>Employee Login</Text>

      <TextInput
        style={styles.input}
        placeholder="Mobile Number"
        keyboardType="phone-pad"
        maxLength={10}
        value={phone}
        onChangeText={handlePhoneChange}
      />

      {suggestions.length > 0 && (
        <View style={styles.dropdown}>
          {suggestions.map((item, index) => (
            <Text
              key={index}
              style={styles.item}
              onPress={() => {
                setPhone(item);
                setSuggestions([]);
              }}
            >
              {item}
            </Text>
          ))}
        </View>
      )}

      <TouchableOpacity style={styles.button} onPress={handleLogin}>
        {loading
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.buttonText}>LOGIN</Text>
        }
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, justifyContent: 'center',
    padding: 20, backgroundColor: '#fff',
    paddingBottom: 100,
  },
  brandName: {
    fontSize: 28, textAlign: 'center',
    marginBottom: 40, fontWeight: 'bold',
    color: '#4d027f',


  },
  title: {
    fontSize: 22, textAlign: 'center',
    marginBottom: 20
  },
  input: {
    borderWidth: 1, borderColor: '#ccc',
    padding: 12, marginBottom: 20,
    borderRadius: 8
  },
  button: {
    backgroundColor: '#4d027f',
    padding: 15, alignItems: 'center',
    borderRadius: 8
  },
  buttonText: {
    color: '#fff', fontWeight: 'bold'
  },
  logo: {
    width: 100,
    height: 100,
    alignSelf: 'center',
    marginBottom: -10,
    marginTop: -40,
  },
  dropdown: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ccc",
    marginTop: 5,
  },
  item: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
});