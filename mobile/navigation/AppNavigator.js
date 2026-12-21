import React, { useState, useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { 
  TouchableOpacity, 
  Text, 
  View, 
  Modal, 
  StyleSheet,
  ScrollView,
  Linking
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';

import SplashScreen from '../screens/SplashScreen';
import AuthScreen from '../screens/AuthScreen';
import HomeScreen from '../screens/HomeScreen';
import LoyaltyScreen from '../screens/LoyaltyScreen';
import ProfileScreen from '../screens/ProfileScreen';
import OffersScreen from '../screens/OffersScreen';
import AboutScreen from '../screens/AboutScreen';
import StaffPortalScreen from '../screens/StaffPortalScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import { extractPasswordResetRequest } from '../services/passwordReset';
import { campaignTheme } from '../services/seasonalCampaign';
import { SeasonalOverlay } from '../components/SeasonalEffects';

const Tab = createBottomTabNavigator();

export default function AppNavigator() {
  const { theme, colors, splashDone, isLoggedIn, isGuest, language, setLanguage, t, isStaff, userRole, seasonalCampaign } = useApp();
  const [langModalVisible, setLangModalVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [aboutUsVisible, setAboutUsVisible] = useState(false);
  const [staffPortalVisible, setStaffPortalVisible] = useState(false);
  const [customerPreview, setCustomerPreview] = useState(false);
  const [passwordResetRequest, setPasswordResetRequest] = useState(null);
  const navigationRef = React.useRef(null);
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 12);

  useEffect(() => {
    const handleUrl = ({ url } = {}) => {
      const request = extractPasswordResetRequest(url);
      if (request) setPasswordResetRequest(request);
    };

    Linking.getInitialURL().then((url) => handleUrl({ url })).catch(() => {});
    const subscription = Linking.addEventListener('url', handleUrl);
    return () => subscription.remove();
  }, []);

  // Close profile modal if auth is requested or logged out
  useEffect(() => {
    if (!isLoggedIn && !isGuest) {
      setProfileVisible(false);
      setCustomerPreview(false);
    }
  }, [isLoggedIn, isGuest]);

  useEffect(() => {
    if (!isStaff) setCustomerPreview(false);
  }, [isStaff]);

  useEffect(() => {
    const openNotificationTarget = (response) => {
      const data = response?.notification?.request?.content?.data || {};
      const screen = data.screen;
      if (!screen && !data.productId && !data.categoryId) return;

      if (screen === 'Profile') {
        setProfileVisible(true);
        return;
      }

      if (screen === 'Loyalty') {
        navigationRef.current?.navigate(t('loyalty'));
        return;
      }

      if (screen === 'Offers') {
        navigationRef.current?.navigate(t('offers'), {
          initialTab: data.tab || 'all',
          _pushTs: Date.now()
        });
        return;
      }

      if (screen === 'OrderPickup') {
        navigationRef.current?.navigate(t('orderPickup'));
        return;
      }

      navigationRef.current?.navigate(t('menu'), {
        productId: data.productId || '',
        categoryId: data.categoryId || '',
        _pushTs: Date.now()
      });
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(openNotificationTarget);
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) openNotificationTarget(response);
    }).catch(() => {});
    return () => subscription.remove();
  }, [language]);

  if (!splashDone) {
    return <SplashScreen />;
  }

  if (passwordResetRequest) {
    return (
      <ResetPasswordScreen
        request={passwordResetRequest}
        onClose={() => setPasswordResetRequest(null)}
      />
    );
  }

  if (!isLoggedIn && !isGuest) {
    return <AuthScreen />;
  }

  if (isStaff && !customerPreview) {
    return (
      <View style={[styles.staffRoot, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <StaffPortalScreen onViewCustomer={() => setCustomerPreview(true)} />
      </View>
    );
  }

  const getFlag = (lang) => {
    if (lang === 'ro') return '🇷🇴 RO';
    if (lang === 'en') return '🇬🇧 EN';
    if (lang === 'hu') return '🇭🇺 HU';
    return 'RO';
  };

  const getRoyalSupplierText = () => {
    if (language === 'ro') return '👑 FURNIZOR OFICIAL AL CASEI REGALE';
    if (language === 'en') return '👑 OFFICIAL SUPPLIER OF THE ROYAL HOUSE';
    if (language === 'hu') return '👑 A KIRÁLYI HÁZ HIVATALOS BESZÁLLÍTÓJA';
    return '👑 FURNIZOR OFICIAL AL CASEI REGALE';
  };

  return (
    <View style={[styles.appShell, { backgroundColor: colors.bg }]}>
      {isStaff && customerPreview && (
        <View style={[styles.previewBar, { paddingTop: insets.top, backgroundColor: '#2a1b1f' }]}> 
          <View style={styles.previewBarCopy}>
            <Ionicons name="eye-outline" size={17} color="#fff" />
            <View>
              <Text style={styles.previewBarTitle}>Previzualizare client</Text>
              <Text style={styles.previewBarSubtitle}>Comenzile și acțiunile sunt reale</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.previewReturnBtn} onPress={() => setCustomerPreview(false)}>
            <Ionicons name="arrow-back" size={16} color="#2a1b1f" />
            <Text style={styles.previewReturnText}>Înapoi la lucru</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.customerApp}>
      {/* Zăpadă (Crăciun) sau ouă (Paște), cât timp campania e activă în webadmin */}
      <SeasonalOverlay theme={campaignTheme(seasonalCampaign)} />
      <NavigationContainer ref={navigationRef}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            tabBarIcon: ({ focused, size }) => {
              let iconName;
              const routeName = route.name;

              if (routeName === t('menu')) {
                iconName = focused ? 'restaurant' : 'restaurant-outline';
              } else if (routeName === t('loyalty')) {
                iconName = focused ? 'ribbon' : 'ribbon-outline';
              } else if (routeName === t('orderPickup')) {
                iconName = focused ? 'bag-check' : 'bag-check-outline';
              } else if (routeName === t('offers')) {
                iconName = focused ? 'pricetag' : 'pricetag-outline';
              } else {
                iconName = 'help-circle-outline';
              }

              return <Ionicons name={iconName} size={size} color={focused ? colors.gold : colors.textMuted} />;
            },
            tabBarActiveTintColor: colors.gold,
            tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600' },
            tabBarInactiveTintColor: colors.textMuted,
            tabBarStyle: {
              backgroundColor: colors.cardBg,
              borderTopColor: colors.border,
              borderTopWidth: 1,
              paddingBottom: bottomInset,
              paddingTop: 8,
              height: 60 + bottomInset,
            },
            headerStyle: {
              backgroundColor: colors.cardBg,
              borderBottomColor: colors.border,
              borderBottomWidth: 1,
              elevation: 0,
              shadowOpacity: 0,
            },
            headerTintColor: colors.text,
            headerTitleStyle: {
              fontFamily: 'System',
              fontWeight: 'bold',
              fontSize: 18,
              color: colors.gold,
            },
            headerTitleAlign: 'center',
            headerLeft: () => (
              <TouchableOpacity 
                style={[styles.aboutBtn, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                onPress={() => setAboutUsVisible(true)}
              >
                <Ionicons name="information-circle-outline" size={20} color={colors.gold} />
              </TouchableOpacity>
            ),
            headerRight: () => (
              <View style={styles.headerRightContainer}>
                {isStaff && !customerPreview && (
                  <TouchableOpacity 
                    style={[styles.staffPortalBtn, { backgroundColor: '#ffedd5', borderColor: '#fdba74' }]}
                    onPress={() => setStaffPortalVisible(true)}
                  >
                    <Ionicons name="restaurant" size={15} color="#c2410c" />
                    <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#c2410c', marginLeft: 3 }}>
                      {userRole === 'kitchen' ? 'KDS' : 'Staff'}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity 
                  style={[styles.langBtn, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  onPress={() => setLangModalVisible(true)}
                >
                  <Text style={[styles.langText, { color: colors.gold }]}>
                    {getFlag(language)}
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[styles.profileHeaderBtn, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  onPress={() => setProfileVisible(true)}
                >
                  <Ionicons name="person-circle-outline" size={20} color={colors.gold} />
                </TouchableOpacity>
              </View>
            ),
            sceneContainerStyle: {
              backgroundColor: colors.bg,
            }
          })}
        >
          <Tab.Screen name={t('menu')} component={HomeScreen} options={{ title: t('menuCatalog') }} />
          <Tab.Screen name={t('loyalty')} component={LoyaltyScreen} options={{ title: t('loyaltyClub') }} />
          <Tab.Screen
            name={t('orderPickup')}
            component={HomeScreen}
            initialParams={{ quickMode: true }}
            options={{ title: t('orderPickupTitle') }}
          />
          <Tab.Screen name={t('offers')} component={OffersScreen} options={{ title: t('exclusiveOffers') }} />
        </Tab.Navigator>
      </NavigationContainer>
      </View>

      {/* PROFILE SCREEN MODAL */}
      <Modal
        visible={profileVisible}
        animationType="slide"
        onRequestClose={() => setProfileVisible(false)}
      >
        <View style={[styles.modalScreenContainer, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
          {/* Custom Header */}
          <View style={[styles.modalHeader, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <TouchableOpacity 
              style={styles.modalBackBtn}
              onPress={() => setProfileVisible(false)}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.modalTitleText, { color: colors.gold }]}>{t('profileTitle')}</Text>
            <View style={{ width: 40 }} />
          </View>
          
          <ProfileScreen />
        </View>
      </Modal>

      {/* ABOUT US MODAL */}
      <Modal
        visible={aboutUsVisible}
        animationType="slide"
        onRequestClose={() => setAboutUsVisible(false)}
      >
        <View style={[styles.modalScreenContainer, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
          {/* Custom Header */}
          <View style={[styles.modalHeader, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <TouchableOpacity 
              style={styles.modalBackBtn}
              onPress={() => setAboutUsVisible(false)}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.modalTitleText, { color: colors.gold }]}>{t('aboutUsTitle')}</Text>
            <View style={{ width: 40 }} />
          </View>
          
          <AboutScreen />
        </View>
      </Modal>

      {/* STAFF / KITCHEN / ADMIN PORTAL MODAL */}
      <Modal
        visible={staffPortalVisible}
        animationType="slide"
        onRequestClose={() => setStaffPortalVisible(false)}
      >
        <View style={[styles.modalScreenContainer, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
          <StaffPortalScreen onClose={() => setStaffPortalVisible(false)} />
        </View>
      </Modal>

      {/* LANGUAGE SELECTOR MODAL */}
      <Modal
        visible={langModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setLangModalVisible(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay} 
          activeOpacity={1} 
          onPress={() => setLangModalVisible(false)}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Select Language / Alege Limba</Text>
            
            <TouchableOpacity 
              style={[styles.langOption, language === 'ro' && { backgroundColor: colors.inputBg }]}
              onPress={() => {
                setLanguage('ro');
                setLangModalVisible(false);
              }}
            >
              <Text style={styles.optionFlag}>🇷🇴</Text>
              <Text style={[styles.optionText, { color: colors.text }]}>Română</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.langOption, language === 'en' && { backgroundColor: colors.inputBg }]}
              onPress={() => {
                setLanguage('en');
                setLangModalVisible(false);
              }}
            >
              <Text style={styles.optionFlag}>🇬🇧</Text>
              <Text style={[styles.optionText, { color: colors.text }]}>English</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.langOption, language === 'hu' && { backgroundColor: colors.inputBg }]}
              onPress={() => {
                setLanguage('hu');
                setLangModalVisible(false);
              }}
            >
              <Text style={styles.optionFlag}>🇭🇺</Text>
              <Text style={[styles.optionText, { color: colors.text }]}>Magyar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
  },
  customerApp: {
    flex: 1,
  },
  staffRoot: {
    flex: 1,
  },
  previewBar: {
    minHeight: 58,
    paddingHorizontal: 14,
    paddingBottom: 9,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewBarCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewBarTitle: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  previewBarSubtitle: {
    color: '#d8c8cd',
    fontSize: 9,
    marginTop: 1,
  },
  previewReturnBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#fff0f6',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewReturnText: {
    color: '#2a1b1f',
    fontSize: 11,
    fontWeight: '900',
  },
  headerRightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 15,
  },
  langBtn: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  aboutBtn: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 15,
  },
  profileHeaderBtn: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalContent: {
    width: '80%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center'
  },
  langOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8
  },
  optionFlag: {
    fontSize: 22,
    marginRight: 12
  },
  optionText: {
    fontSize: 16,
    fontWeight: '600'
  },
  // Modal Screen Styles
  modalScreenContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  modalBackBtn: {
    padding: 4,
  },
  modalTitleText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  staffPortalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 6,
  },
});
