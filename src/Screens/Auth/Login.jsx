import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Colors } from '../../../important/Colors';
import CustomTextInput from '../../Components/CustomInput';
import { useForm } from 'react-hook-form';
import { moderateScale, scale, verticalScale } from 'react-native-size-matters';
import CustomButton from '../../Components/CustomButton';
import { useDispatch } from 'react-redux';
import { getBaseUrlAPI, Login } from '../../Redux/Reducers/Actions';
import { useLanguage } from '../../Localization/LanguageContext';

const LoginScreen = () => {
  const { t } = useLanguage();
  const dispatch = useDispatch();

  const [loader, setLoader] = useState(false);
  const [userType, setUserType] = useState('admin');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const typeOptions = [
    { label: 'Admin', value: 'admin' },
    { label: 'Staff', value: 'staff' },
  ];

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    mode: 'all',
    defaultValues: {
      email: '',
      password: '',
      staffEmail: '',
    },
  });

  const handleTypeSelect = (type) => {
    setUserType(type);
    setDropdownOpen(false);
  };

  const handleLogin = async data => {
    setLoader(true);
    try {
      const loginData = {
        ...data,
        type: userType,
        staffEmail: userType === 'staff' ? data.staffEmail : undefined,
      };

      console.log('🔹 Fetching Base URL using:', loginData);

      const baseUrl = await getBaseUrlAPI(loginData, dispatch, setLoader);

      console.log('✅ Base URL ready:', baseUrl);

      if (baseUrl) {
        const loginPayload = userType === 'staff'
          ? { ...data, email: data.staffEmail }
          : data;
        dispatch(Login(loginPayload, setLoader));
      } else {
        Alert.alert('Error', 'Base URL not found. Please try again.');
        setLoader(false);
      }
    } catch (error) {
      console.log('Error in handleLogin:', error);
      Alert.alert('Error', 'Failed to connect. Please try again.');
      setLoader(false);
    }
  };


  // const email = 'foodola@gmail.com'
  // const password = 'admin1234'

  // useEffect(() => {
  //   (async () => {
  //     try {
  //       const base = await getBaseUrlAPI(email, password, dispatch);
  //       console.log('Fetched Base URL:', base);
  //       setBaseReady(true);
  //     } catch (error) {
  //       console.log('Base URL fetch failed');
  //     }
  //   })();
  // }, []);

  // const handleLogin = data => {
  //   if (!baseReady) {
  //     alert('Please wait, setting up connection...');
  //     return;
  //   }
  //   setLoader(true);
  //   dispatch(Login(data, setLoader,));
  // };



  // const handleLogin = data => {
  //   setLoader(true)
  //   // const loginAction: Login = {
  //   //   type: 'LOGIN',
  //   //   payload: {
  //   //     // Provide your user details here
  //   //     // For example:
  //   //     id: 1,
  //   //     username: 'john_doe',
  //   //     email: data.email,
  //   //   },
  //   // };
  //   // console.log('first',data)
  //   dispatch(Login(data, setLoader));
  //   // dispatch(loginAction);
  // };

  const [index, setIndex] = useState(100);
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.titleText}>
          <Text style={styles.title}>{t('login')}</Text>
        </View>

        {/* Company Email */}
        <View style={styles.inputStyles}>
          <CustomTextInput
            onFocus={() => setIndex(0)}
            control={control}
            keyboardType="email-address"
            name="email"
            rules={{
              required: '*Email is required',
              pattern: {
                value: /^\w+([.-]?\w+)@\w+([.-]?\w+)(\.\w{2,3})+$/,
                message: 'Email is not valid',
              },
            }}
            placeholder={t('enterEmail')}
          />
          {errors.email && (
            <Text style={{ color: Colors.buttongrad1 }}>
              {errors.email.message}
            </Text>
          )}
        </View>

        {/* Password */}
        <View style={styles.inputStyles}>
          <CustomTextInput
            password
            onFocus={() => setIndex(1)}
            control={control}
            name="password"
            rules={{
              required: '*Password is required',
              minLength: {
                value: 8,
                message: '*Password too short (minimum length is 8)',
              },
              maxLength: {
                value: 16,
                message: '*Password too long (maximum length is 16)',
              },
            }}
            restyle={{ width: '90%' }}
            placeholder={t('enterPassword')}
            maxLength={20}
            placeholderTextColor={'#32323266'}
          />
          {errors.password && (
            <Text style={{ color: Colors.buttongrad1 }}>
              {errors.password.message}
            </Text>
          )}
        </View>

        
        {/* <View style={styles.inputStyles}>
          <Text style={styles.label}>Login As</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setDropdownOpen(!dropdownOpen)}
            activeOpacity={0.8}
          >
            <Text style={styles.dropdownText}>
              {userType === 'admin' ? 'Admin' : 'Staff'}
            </Text>
            <Text style={styles.dropdownArrow}>{dropdownOpen ? '▲' : '▼'}</Text>
          </TouchableOpacity>

          {dropdownOpen && (
            <View style={styles.dropdownList}>
              {typeOptions.map(option => (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.dropdownItem,
                    userType === option.value && styles.dropdownItemActive,
                  ]}
                  onPress={() => handleTypeSelect(option.value)}
                >
                  <Text
                    style={[
                      styles.dropdownItemText,
                      userType === option.value && styles.dropdownItemTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

       
        {userType === 'staff' && (
          <View style={styles.inputStyles}>
            <CustomTextInput
              onFocus={() => setIndex(2)}
              control={control}
              keyboardType="email-address"
              name="staffEmail"
              rules={{
                required: '*Staff Email is required',
                pattern: {
                  value: /^\w+([.-]?\w+)@\w+([.-]?\w+)(\.\w{2,3})+$/,
                  message: 'Staff Email is not valid',
                },
              }}
              placeholder="Staff Email Address"
            />
            {errors.staffEmail && (
              <Text style={{ color: Colors.buttongrad1 }}>
                {errors.staffEmail.message}
              </Text>
            )}
          </View>
        )} */}

        <CustomButton
          onPress={handleSubmit(handleLogin)}
          loader={loader}
          title={t('login')}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
  },
  titleText: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: moderateScale(20),
  },
  inputStyles: { marginBottom: scale(16) },
  card: {
    marginHorizontal: 20,
    backgroundColor: Colors.backgroundColor,
    paddingHorizontal: moderateScale(15),
    paddingVertical: moderateScale(20),
    borderRadius: scale(10),
    shadowOffset: {
      height: scale(10),
      width: scale(5),
    },
    shadowColor: Colors.iconBackground,
    shadowOpacity: 1,
  },
  title: {
    color: Colors.iconBackground,
    fontSize: 20,
    fontFamily: 'OpenSans-Bold',
  },
  label: {
    color: Colors.iconBackground,
    fontSize: scale(12),
    fontFamily: 'OpenSans-SemiBold',
    marginBottom: verticalScale(4),
    marginLeft: scale(2),
  },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: scale(1),
    borderColor: Colors.primaryOrg,
    borderRadius: scale(10),
    paddingHorizontal: moderateScale(15),
    height: verticalScale(42),
    backgroundColor: Colors.textColor,
  },
  dropdownText: {
    color: Colors.textBlackColor,
    fontSize: scale(14),
    fontFamily: 'OpenSans-Regular',
  },
  dropdownArrow: {
    color: Colors.iconBackground,
    fontSize: scale(11),
  },
  dropdownList: {
    borderWidth: scale(1),
    borderColor: Colors.primaryOrg,
    borderRadius: scale(8),
    marginTop: verticalScale(4),
    backgroundColor: Colors.textColor,
    overflow: 'hidden',
    zIndex: 999,
  },
  dropdownItem: {
    paddingVertical: verticalScale(10),
    paddingHorizontal: moderateScale(15),
  },
  dropdownItemActive: {
    backgroundColor: Colors.primaryOrg + '33',
  },
  dropdownItemText: {
    color: Colors.textBlackColor,
    fontSize: scale(13),
    fontFamily: 'OpenSans-Regular',
  },
  dropdownItemTextActive: {
    color: Colors.primaryOrg,
    fontFamily: 'OpenSans-SemiBold',
  },
  noStaffText: {
    color: Colors.iconBackground,
    fontSize: scale(13),
    textAlign: 'center',
    padding: moderateScale(12),
    fontFamily: 'OpenSans-Regular',
  },
});

export default LoginScreen;