import React, { useState, useEffect, useRef } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import {
  StyleSheet, Text, View, TextInput, TouchableOpacity,
  ScrollView, Alert, Linking, ActivityIndicator
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Camera } from 'expo-camera';

export default function App() {
  const [ws, setWs] = useState(null);
  const [connected, setConnected] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [textToSend, setTextToSend] = useState('');
  const [linkToSend, setLinkToSend] = useState('');
  const cameraRef = useRef(null);

  const addLog = (msg, type = 'info') => {
    setLogs(prev => [{ text: msg, type, time: new Date().toLocaleTimeString() }, ...prev.slice(0, 20)]);
  };

  const connectWebSocket = (url) => {
    if (ws) ws.close();
    const socket = new WebSocket(url);
    socket.onopen = () => {
      setConnected(true);
      addLog('✅ Connected to server', 'success');
      socket.send(JSON.stringify({ type: 'register', clientType: 'mobile' }));
    };
    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'registered') return;
      // Received from PC
      if (msg.type === 'text' || msg.type === 'link') {
        addLog(`📥 Received ${msg.type}: ${msg.content}`, 'received');
        Alert.alert(`New ${msg.type}`, msg.content, [
          { text: 'OK' },
          { text: 'Open Link', onPress: () => msg.type === 'link' && Linking.openURL(msg.content) }
        ]);
      } else if (msg.type === 'file') {
        addLog(`📎 Received file: ${msg.filename}`, 'received');
        saveBase64File(msg.content, msg.filename);
      }
    };
    socket.onclose = () => {
      setConnected(false);
      addLog('❌ Disconnected', 'error');
    };
    socket.onerror = (err) => {
      addLog(`WebSocket error: ${err.message}`, 'error');
    };
    setWs(socket);
  };

  const saveBase64File = async (base64Data, filename) => {
    try {
      // base64Data format: data:application/octet-stream;base64,...
      const base64Content = base64Data.split(',')[1];
      const fileUri = FileSystem.documentDirectory + filename;
      await FileSystem.writeAsStringAsync(fileUri, base64Content, { encoding: FileSystem.EncodingType.Base64 });
      addLog(`File saved: ${filename} at ${fileUri}`, 'success');
      Alert.alert('File received', `Saved as ${filename}`);
    } catch (err) {
      addLog(`Failed to save file: ${err.message}`, 'error');
    }
  };

  const sendMessage = (type, content, filename = '') => {
    if (!connected || !ws) {
      Alert.alert('Not connected', 'Please connect to server first');
      return;
    }
    const payload = JSON.stringify({ type, content, filename });
    ws.send(payload);
    addLog(`📤 Sent ${type}: ${content.substring(0, 50)}`, 'sent');
  };

  const handleSendText = () => {
    if (textToSend.trim()) {
      sendMessage('text', textToSend);
      setTextToSend('');
    }
  };

  const handleSendLink = () => {
    if (linkToSend.trim()) {
      sendMessage('link', linkToSend);
      setLinkToSend('');
    }
  };

const pickFile = async () => {
  if (!connected || !ws) {
    Alert.alert('Not connected', 'Connect to server first');
    return;
  }
  try {
    const result = await DocumentPicker.getDocumentAsync({});
    if (result.type === 'success') {
      const file = result;
      const base64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const payload = JSON.stringify({
        type: 'file',
        content: `data:${file.mimeType};base64,${base64}`,
        filename: file.name,
      });
      ws.send(payload);
      addLog(`📤 Sent file: ${file.name}`, 'sent');
    }
  } catch (err) {
    addLog(`File pick error: ${err.message}`, 'error');
  }
};

  const handleQRScan = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Camera permission is required to scan QR');
      return;
    }
    setScanning(true);
  };

  const onQRRead = (e) => {
    const url = e.data;
    setScanning(false);
    if (url.startsWith('ws://')) {
      setServerUrl(url);
      connectWebSocket(url);
      addLog(`Connecting to ${url}`, 'info');
    } else {
      Alert.alert('Invalid QR', 'The QR does not contain a valid WebSocket URL');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>JShare Mobile</Text>
      <View style={styles.statusBar}>
        <Text style={[styles.status, connected ? styles.connected : styles.disconnected]}>
          {connected ? '● Connected' : '○ Disconnected'}
        </Text>
      </View>

      {!connected ? (
        <View style={styles.connectCard}>
          <TextInput
            style={styles.input}
            placeholder="ws://192.168.1.100:3000"
            value={manualUrl}
            onChangeText={setManualUrl}
          />
          <TouchableOpacity style={styles.button} onPress={() => connectWebSocket(manualUrl)}>
            <Text style={styles.buttonText}>Connect Manually</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={handleQRScan}>
            <Text style={styles.buttonText}>Scan QR Code</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={styles.sendSection}>
          <Text style={styles.sectionTitle}>Send to PC</Text>
          <TextInput
            style={styles.input}
            placeholder="Link (https://...)"
            value={linkToSend}
            onChangeText={setLinkToSend}
          />
          <TouchableOpacity style={styles.button} onPress={handleSendLink}>
            <Text style={styles.buttonText}>Send Link</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder="Plain text"
            value={textToSend}
            onChangeText={setTextToSend}
          />
          <TouchableOpacity style={styles.button} onPress={handleSendText}>
            <Text style={styles.buttonText}>Send Text</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={pickFile}>
            <Text style={styles.buttonText}>Send File (coming soon)</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <View style={styles.logSection}>
        <Text style={styles.sectionTitle}>Activity Log</Text>
        <ScrollView style={styles.logList}>
          {logs.map((log, idx) => (
            <Text key={idx} style={[styles.logText, { color: log.type === 'error' ? 'red' : log.type === 'success' ? 'green' : '#333' }]}>
              [{log.time}] {log.text}
            </Text>
          ))}
        </ScrollView>
      </View>

      {scanning && (
        <View style={styles.scannerContainer}>
          <Camera
            ref={cameraRef}
            style={StyleSheet.absoluteFillObject}
            onBarCodeScanned={onQRRead}
            barCodeScannerSettings={{ barCodeTypes: ['qr'] }}
          />
          <TouchableOpacity style={styles.cancelButton} onPress={() => setScanning(false)}>
            <Text style={styles.buttonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 50, paddingHorizontal: 20, backgroundColor: '#f8f9fa' },
  title: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
  statusBar: { alignItems: 'center', marginBottom: 20 },
  status: { fontSize: 16, fontWeight: 'bold' },
  connected: { color: 'green' },
  disconnected: { color: 'red' },
  connectCard: { backgroundColor: 'white', borderRadius: 12, padding: 16, marginBottom: 20 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, marginVertical: 8, backgroundColor: 'white' },
  button: { backgroundColor: '#007aff', padding: 12, borderRadius: 8, marginVertical: 5, alignItems: 'center' },
  buttonText: { color: 'white', fontWeight: 'bold' },
  sendSection: { flex: 1, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginVertical: 10 },
  logSection: { flex: 1, maxHeight: 200, backgroundColor: '#e9ecef', borderRadius: 12, padding: 10 },
  logList: { flex: 1 },
  logText: { fontSize: 12, marginVertical: 2 },
  scannerContainer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'black', justifyContent: 'flex-end' },
  cancelButton: { backgroundColor: 'white', margin: 20, padding: 12, borderRadius: 8, alignItems: 'center' },
});