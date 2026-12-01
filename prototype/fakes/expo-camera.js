// În prototip camera nu pornește (ar cere acces la camera celui care privește).
// Portalul arată cardul „Activează camera”, iar codul se introduce manual.
import React from 'react';
import { Alert, View, Text } from 'react-native';

export function useCameraPermissions() {
  const request = async () => {
    Alert.alert('Camera în prototip', 'Aici camera nu se folosește. Introdu codul de ridicare de 6 cifre de pe ecranul clientului.');
    return { granted: false };
  };
  return [{ granted: false, canAskAgain: true, status: 'denied' }, request];
}

export function CameraView({ style }) {
  return (
    <View style={[style, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1d1418' }]}>
      <Text style={{ color: '#fff' }}>Camera (prototip)</Text>
    </View>
  );
}

export const Camera = CameraView;
export default { useCameraPermissions, CameraView };
