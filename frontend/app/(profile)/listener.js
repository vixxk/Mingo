import { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  BackHandler,
  Platform,
  Vibration,
  ScrollView,
} from 'react-native';
import { 
  requestRecordingPermissionsAsync, 
  setAudioModeAsync, 
  RecordingPresets, 
  createAudioPlayer,
  useAudioRecorder,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File as ExpoFile, UploadType } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ms, s, vs, SCREEN_WIDTH, SCREEN_HEIGHT, hp, wp } from '../../utils/responsive';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FloatingCoin from '../../components/shared/FloatingCoin';
import { userAPI, authAPI } from '../../utils/api';
import LogoutPopup from '../../components/shared/LogoutPopup';
import ToastNotification from '../../components/shared/ToastNotification';
import ConfirmSwitchRolePopup from '../../components/shared/ConfirmSwitchRolePopup';
import { socketService } from '../../utils/socket';
import { restartApp } from '../../utils/restartApp';
import { BRAND } from '../../utils/brand';

const TALKMINGO_LANGUAGE_SAMPLES = [
  { language: 'Hindi', text: 'नमस्ते, टॉक मिंगो में आपका स्वागत है। मैं आपकी बात धैर्य से सुनने और आपसे सम्मान के साथ बात करने के लिए यहाँ हूँ। आप मुझसे आराम से बात कर सकते हैं।' },
  { language: 'English', text: 'Hello, welcome to TalkMingo. I am here to listen to you patiently and speak with you respectfully. You can talk to me freely.' },
  { language: 'Telugu', text: 'నమస్తే, టాక్‌మింగోకు స్వాగతం. నేను మీ మాటలను ఓపికగా వినడానికి మరియు మీతో గౌరవంగా మాట్లాడడానికి ఇక్కడ ఉన్నాను. మీరు నాతో స్వేచ్ఛగా మాట్లాడవచ్చు.' },
  { language: 'Malayalam', text: 'നമസ്കാരം, ടോക്ക്മിംഗോയിലേക്ക് സ്വാഗതം. നിങ്ങളുടെ കാര്യങ്ങൾ ക്ഷമയോടെ കേൾക്കാനും നിങ്ങളോട് ബഹുമാനത്തോടെ സംസാരിക്കാനും ഞാൻ ഇവിടെ ഉണ്ട്. നിങ്ങൾക്ക് എന്നോട് സ്വതന്ത്രമായി സംസാരിക്കാം.' },
  { language: 'Kannada', text: 'ನಮಸ್ಕಾರ, ಟಾಕ್‍ಮಿಂಗೋಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ಮಾತನ್ನು ಸಹನೆಯಿಂದ ಕೇಳಲು ಮತ್ತು ನಿಮ್ಮೊಂದಿಗೆ ಗೌರವದಿಂದ ಮಾತನಾಡಲು ನಾನು ಇಲ್ಲಿ ಇದ್ದೇನೆ. ನೀವು ನನ್ನೊಂದಿಗೆ ಮುಕ್ತವಾಗಿ ಮಾತನಾಡಬಹುದು.' },
  { language: 'Tamil', text: 'வணக்கம், டாக்மிங்கோவிற்கு வரவேற்கிறோம். உங்கள் பேச்சை பொறுமையாகக் கேட்கவும், உங்களுடன் மரியாதையுடன் பேசவும் நான் இங்கே இருக்கிறேன். நீங்கள் என்னுடன் சுதந்திரமாகப் பேசலாம்.' },
  { language: 'Marathi', text: 'नमस्कार, टॉक मिंगोमध्ये तुमचे स्वागत आहे. तुमचे बोलणे शांतपणे ऐकण्यासाठी आणि तुमच्याशी आदराने बोलण्यासाठी मी येथे आहे. तुम्ही माझ्याशी मोकळेपणाने बोलू शकता.' },
  { language: 'Punjabi', text: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਟਾਕਮਿੰਗੋ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਮੈਂ ਤੁਹਾਡੀ ਗੱਲ ਧੀਰਜ ਨਾਲ ਸੁਣਨ ਅਤੇ ਤੁਹਾਡੇ ਨਾਲ ਆਦਰ ਨਾਲ ਗੱਲ ਕਰਨ ਲਈ ਇੱਥੇ ਹਾਂ। ਤੁਸੀਂ ਮੇਰੇ ਨਾਲ ਖੁੱਲ੍ਹ ਕੇ ਗੱਲ ਕਰ ਸਕਦੇ ਹੋ।' },
  { language: 'Bengali', text: 'নমস্কার, টকমীঙ্গোতে আপনাকে স্বাগতম। আমি ধৈর্য ধরে আপনার কথা শুনতে এবং সম্মানের সঙ্গে আপনার সঙ্গে কথা বলতে এখানে আছি। আপনি আমার সঙ্গে স্বচ্ছন্দে কথা বলতে পারেন।' },
  { language: 'Odia', text: 'ନମସ୍କାର, ଟକ୍‌ମିଙ୍ଗୋକୁ ଆପଣଙ୍କୁ ସ୍ୱାଗତ। ମୁଁ ଆପଣଙ୍କ କଥା ଧୈର୍ଯ୍ୟର ସହିତ ଶୁଣିବାକୁ ଏବଂ ଆପଣଙ୍କ ସହିତ ସମ୍ମାନର ସହିତ କଥା ହେବାକୁ ଏଠାରେ ଅଛି। ଆପଣ ମୋ ସହିତ ନିର୍ଭୟରେ କଥା ହୋଇପାରିବେ।' },
  { language: 'Assamese', text: 'নমস্কাৰ, টকমিংগোলৈ আপোনাক স্বাগতম। মই আপোনাৰ কথা ধৈৰ্যৰে শুনিবলৈ আৰু আপোনাৰ সৈতে সন্মানসহকাৰে কথা পাতিবলৈ ইয়াত আছোঁ। আপুনি মোৰ সৈতে স্বাচ্ছন্দ্যে কথা পাতিব পাৰে।' },
  { language: 'Gujarati', text: 'નમસ્તે, ટોકમિંગોમાં તમારું સ્વાગત છે. હું તમારી વાત ધીરજથી સાંભળવા અને તમારી સાથે સન્માનપૂર્વક વાત કરવા અહીં છું. તમે મારી સાથે નિર્ભયતાથી વાત કરી શકો છો.' },
];

const TUKTUK_LANGUAGE_SAMPLES = [
  { language: 'Hindi', text: 'नमस्ते, टुकटुक में आपका स्वागत है। मैं आपकी बात धैर्य से सुनने और आपसे सम्मान के साथ बात करने के लिए यहाँ हूँ। आप मुझसे आराम से बात कर सकते हैं।' },
  { language: 'English', text: 'Hello, welcome to TukTuk. I am here to listen to you patiently and speak with you respectfully. You can talk to me freely.' },
  { language: 'Telugu', text: 'నమస్తే, టుక్‌టుక్‌కు స్వాగతం. నేను మీ మాటలను ఓపికగా వినడానికి మరియు మీతో గౌరవంగా మాట్లాడడానికి ఇక్కడ ఉన్నాను. మీరు నాతో స్వేచ్ఛగా మాట్లాడవచ్చు.' },
  { language: 'Malayalam', text: 'നമസ്കാരം, ടുക് ടുക്കിലേക്ക് സ്വാഗതം. നിങ്ങളുടെ കാര്യങ്ങൾ ക്ഷമയോടെ കേൾക്കാനും നിങ്ങളോട് ബഹുമാനത്തോടെ സംസാരിക്കാനും ഞാൻ ഇവിടെ ഉണ്ട്. നിങ്ങൾക്ക് എന്നോട് സ്വതന്ത്രമായി സംസാരിക്കാം.' },
  { language: 'Kannada', text: 'ನಮಸ್ಕಾರ, ಟುಕ್‍ಟುಕ್‍ಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ಮಾತನ್ನು ಸಹನೆಯಿಂದ ಕೇಳಲು ಮತ್ತು ನಿಮ್ಮೊಂದಿಗೆ ಗೌರವದಿಂದ ಮಾತನಾಡಲು ನಾನು ಇಲ್ಲಿ ಇದ್ದೇನೆ. ನೀವು ನನ್ನೊಂದಿಗೆ ಮುಕ್ತವಾಗಿ ಮಾತನಾಡಬಹುದು.' },
  { language: 'Tamil', text: 'வணக்கம், டுக் டுக்-இற்கு வரவேற்கிறோம். உங்கள் பேச்சை பொறுமையாகக் கேட்கவும், உங்களுடன் மரியாதையுடன் பேசவும் நான் இங்கே இருக்கிறேன். நீங்கள் என்னுடன் சுதந்திரமாகப் பேசலாம்.' },
  { language: 'Marathi', text: 'नमस्कार, टुकटुकमध्ये तुमचे स्वागत आहे. तुमचे बोलणे शांतपणे ऐकण्यासाठी आणि तुमच्याशी आदराने बोलण्यासाठी मी येथे आहे. तुम्ही माझ्याशी मोकळेपणाने बोलू शकता.' },
  { language: 'Punjabi', text: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਟੁੱਕਟੁੱਕ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਮੈਂ ਤੁਹਾਡੀ ਗੱਲ ਧੀਰਜ ਨਾਲ ਸੁਣਨ ਅਤੇ ਤੁਹਾਡੇ ਨਾਲ ਆਦਰ ਨਾਲ ਗੱਲ ਕਰਨ ਲਈ ਇੱਥੇ ਹਾਂ। ਤੁਸੀਂ ਮੇਰੇ ਨਾਲ ਖੁੱਲ੍ਹ ਕੇ ਗੱਲ ਕਰ ਸਕਦੇ ਹੋ।' },
  { language: 'Bengali', text: 'নমস্কার, টুকটুকে আপনাকে স্বাগতম। আমি ধৈর্য ধরে আপনার কথা শুনতে এবং সম্মানের সঙ্গে আপনার সঙ্গে কথা বলতে এখানে আছি। আপনি আমার সঙ্গে স্বচ্ছন্দে কথা বলতে পারেন।' },
  { language: 'Odia', text: 'ନମସ୍କାର, ଟୁକ୍‌ଟୁକ୍‌କୁ ଆପଣଙ୍କୁ ସ୍ୱାଗତ। ମୁଁ ଆପଣଙ୍କ କଥା ଧୈର୍ଯ୍ୟର ସହିତ ଶୁଣିବାକୁ ଏବଂ ଆପଣଙ୍କ ସହିତ ସମ୍ମାନର ସହିତ କଥା ହେବାକୁ ଏଠାରେ ଅଛି। ଆପଣ ମୋ ସହିତ ନିର୍ଭୟରେ କଥା ହୋଇପାରିବେ।' },
  { language: 'Assamese', text: 'নমস্কাৰ, টুকটুকলৈ আপোনাক স্বাগতম। মই আপোনাৰ কথা ধৈৰ্যৰে শুনিবলৈ আৰু আপোনাৰ সৈতে সন্মানসহকাৰে কথা পাতিবলৈ ইয়াত আছোঁ। আপুনি মোৰ সৈতে স্বাচ্ছন্দ্যে কথা পাতিব পাৰে।' },
  { language: 'Gujarati', text: 'નમસ્તે, ટુકટુકમાં તમારું સ્વાગત છે. હું તમારી વાત ધીરજથી સાંભળવા અને તમારી સાથે સન્માનપૂર્વક વાત કરવા અહીં છું. તમે મારી સાથે નિર્ભયતાથી વાત કરી શકો છો.' },
];

const languageSamples = BRAND.key === 'tuktuk' ? TUKTUK_LANGUAGE_SAMPLES : TALKMINGO_LANGUAGE_SAMPLES;
/* --- TukTuk static assignment kept for reference ---
const languageSamples = TUKTUK_LANGUAGE_SAMPLES;
*/

const BAR_COUNT = 30;
const MAX_DOC_BYTES = 10 * 1024 * 1024;

const VERIFICATION_DOCS = [
  {
    key: 'aadhar',
    label: 'Aadhar Card',
    required: true,
    hint: 'Upload image (JPG/PNG) or PDF',
    icon: 'card-outline',
  },
  {
    key: 'pan',
    label: 'PAN Card',
    required: true,
    hint: 'Upload image (JPG/PNG) or PDF',
    icon: 'id-card-outline',
  },
  {
    key: 'voter',
    label: 'Voter Card',
    required: false,
    hint: 'Optional — image (JPG/PNG) or PDF',
    icon: 'document-text-outline',
  },
];

const formatDocSize = (bytes) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const resolveDocMeta = (asset, docKey) => {
  const rawName = asset.name || asset.fileName || (asset.uri ? asset.uri.split('/').pop() : '') || `${docKey}`;
  const cleanName = rawName.split('?')[0];
  const extMatch = cleanName.match(/\.([a-z0-9]+)$/i);
  let ext = extMatch ? extMatch[1].toLowerCase() : '';
  let mimeType = (asset.mimeType || '').toLowerCase();

  if (!mimeType) {
    if (ext === 'pdf') mimeType = 'application/pdf';
    else if (ext === 'png') mimeType = 'image/png';
    else if (ext === 'webp') mimeType = 'image/webp';
    else mimeType = 'image/jpeg';
  }
  if (!ext) {
    if (mimeType === 'application/pdf') ext = 'pdf';
    else if (mimeType.includes('png')) ext = 'png';
    else if (mimeType.includes('webp')) ext = 'webp';
    else ext = 'jpg';
  }

  const isPdf = mimeType === 'application/pdf' || ext === 'pdf';
  const isImage = mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext);

  return {
    uri: asset.uri,
    name: cleanName.includes('.') ? cleanName : `${docKey}.${ext}`,
    mimeType: isPdf ? 'application/pdf' : mimeType,
    ext,
    size: asset.size || asset.fileSize || 0,
    isPdf,
    isImage: !isPdf && isImage,
  };
};

const normalizeUploadUri = (uri) => {
  if (!uri || typeof uri !== 'string') return uri;
  if (/^(file|content|https?|blob|data):/i.test(uri)) return uri;
  return uri.startsWith('/') ? `file://${uri}` : uri;
};

const uploadBlobViaFetch = async (uri, uploadUrl, contentType, label) => {
  const resp = await fetch(uri);
  if (!resp.ok) {
    throw new Error(`${label} file could not be found on your device. Please select or record it again.`);
  }
  const blob = await resp.blob();
  if (!blob || blob.size <= 0) {
    throw new Error(`${label} file is empty. Please try again.`);
  }
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': contentType },
  });
  if (!putRes.ok) throw new Error(`Failed to upload ${label} (${putRes.status})`);
  return blob.size;
};

const uploadFileToPresignedUrl = async (localUri, uploadUrl, contentType, label) => {
  const uri = normalizeUploadUri(localUri);
  if (Platform.OS === 'web') {
    return uploadBlobViaFetch(uri, uploadUrl, contentType, label);
  }

  // Prefer expo-file-system File.upload for ExperienceData (%40) and content:// URIs;
  // fall back to verified fetch+blob when Expo Go scopes FilePermissionService away from DocumentPicker cache.
  let localFile = null;
  let canUseExpoFile = false;
  try {
    localFile = new ExpoFile(uri);
    canUseExpoFile = Boolean(localFile.exists);
  } catch {
    canUseExpoFile = false;
  }

  if (canUseExpoFile && localFile) {
    if (typeof localFile.size === 'number' && localFile.size <= 0) {
      throw new Error(`${label} file is empty. Please try again.`);
    }
    const uploadResult = await localFile.upload(uploadUrl, {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      headers: { 'Content-Type': contentType },
    });
    if (!uploadResult || uploadResult.status < 200 || uploadResult.status >= 300) {
      throw new Error(`Failed to upload ${label} (${uploadResult?.status || 'network error'})`);
    }
    return typeof localFile.size === 'number' ? localFile.size : 0;
  }

  return uploadBlobViaFetch(uri, uploadUrl, contentType, label);
};

const COIN_POSITIONS = [
  { top: SCREEN_HEIGHT * 0.03, left: s(80), size: s(30) },
  { top: SCREEN_HEIGHT * 0.01, right: s(40), size: s(26) },
  { top: SCREEN_HEIGHT * 0.08, left: s(130), size: s(32) },
  { top: SCREEN_HEIGHT * 0.11, left: s(5), size: s(28) },
  { top: SCREEN_HEIGHT * 0.10, right: s(15), size: s(26) },
];

const LegalDisclaimerModal = ({ visible, accepted, onToggleAccept, onCancel, onConfirm }) => (
  <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
    <View style={styles.modalOverlay}>
      <LinearGradient
        colors={['#2B0808', '#160606', '#0C0C0C']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.legalModalContent}
      >
        <TouchableOpacity
          style={styles.legalCloseBtn}
          onPress={onCancel}
          activeOpacity={0.75}
          accessibilityLabel="Close declaration"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="close" size={ms(16)} color="#9CA3AF" />
        </TouchableOpacity>

        <View style={styles.legalIconOuter}>
          <View style={styles.legalIconCircle}>
            <Ionicons name="shield-checkmark" size={wp(6.5)} color="#F87171" />
          </View>
        </View>

        <Text style={styles.legalTitle}>Document Authenticity Declaration</Text>

        <View style={styles.legalDeclarationBox}>
          <Text style={styles.legalDeclarationText}>
            I hereby confirm that all documents uploaded by me, including my PAN Card, Aadhaar Card, Voter ID, or any other identity documents, are genuine, valid, accurate, and belong to me.
          </Text>
          <View style={styles.legalDeclarationDivider} />
          <View style={styles.legalPenaltyRow}>
            <View style={styles.legalWarningIconWrap}>
              <Ionicons name="warning" size={ms(14)} color="#F87171" />
            </View>
            <Text style={styles.legalWarningText}>
              I understand that submitting fake, forged, altered, or misleading documents may result in legal action, including prosecution under applicable laws.
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.legalCheckboxCard, accepted && styles.legalCheckboxCardActive]}
          onPress={onToggleAccept}
          activeOpacity={0.8}
        >
          <View style={[styles.legalCheckbox, accepted && styles.legalCheckboxChecked]}>
            {accepted && <Ionicons name="checkmark" size={ms(13)} color="#FFFFFF" />}
          </View>
          <Text style={styles.legalCheckboxLabel}>
            I have read and understood this declaration and confirm that all documents submitted by me are genuine.
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.legalConfirmWrap, !accepted && styles.legalConfirmWrapDisabled]}
          onPress={onConfirm}
          disabled={!accepted}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={accepted ? ['#EF4444', '#B91C1C'] : ['#242424', '#1A1A1A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.legalConfirmBtn}
          >
            {accepted && <Ionicons name="checkmark-circle-outline" size={ms(16)} color="#FFFFFF" />}
            <Text style={[styles.legalConfirmText, !accepted && styles.legalConfirmTextDisabled]}>
              OK, I Confirm
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </LinearGradient>
    </View>
  </Modal>
);

const DocSourceModal = ({ visible, docLabel, onClose, onPickCamera, onPickGallery, onPickFile }) => (
  <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
    <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose}>
      <TouchableOpacity activeOpacity={1} style={styles.sourceSheetWrap}>
        <LinearGradient
          colors={['#280808', '#140606', '#0C0C0C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.sourceSheet}
        >
          <View style={styles.sourceHandle} />

          <View style={styles.sourceHeader}>
            <View style={styles.sourceHeaderIcon}>
              <Ionicons name="cloud-upload-outline" size={ms(18)} color="#F87171" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sourceSheetTitle}>Upload {docLabel}</Text>
              <Text style={styles.sourceSheetSub}>Select an image (JPG/PNG) or PDF document</Text>
            </View>
            <TouchableOpacity style={styles.sourceCloseBtn} onPress={onClose} activeOpacity={0.75}>
              <Ionicons name="close" size={ms(16)} color="#9CA3AF" />
            </TouchableOpacity>
          </View>

          <View style={styles.sourceDivider} />

          <TouchableOpacity style={styles.sourceOption} onPress={onPickCamera} activeOpacity={0.8}>
            <View style={styles.sourceOptionIcon}>
              <Ionicons name="camera-outline" size={ms(18)} color="#F87171" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sourceOptionTitle}>Take Photo</Text>
              <Text style={styles.sourceOptionDesc}>Capture clear document photo using camera</Text>
            </View>
            <View style={styles.sourceChevronWrap}>
              <Ionicons name="chevron-forward" size={ms(14)} color="#FCA5A5" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.sourceOption} onPress={onPickGallery} activeOpacity={0.8}>
            <View style={styles.sourceOptionIcon}>
              <Ionicons name="images-outline" size={ms(18)} color="#FCA5A5" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sourceOptionTitle}>Choose from Gallery</Text>
              <Text style={styles.sourceOptionDesc}>Select saved image from your device</Text>
            </View>
            <View style={styles.sourceChevronWrap}>
              <Ionicons name="chevron-forward" size={ms(14)} color="#FCA5A5" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.sourceOption} onPress={onPickFile} activeOpacity={0.8}>
            <View style={styles.sourceOptionIcon}>
              <Ionicons name="document-attach-outline" size={ms(18)} color="#EF4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sourceOptionTitle}>Choose PDF / File</Text>
              <Text style={styles.sourceOptionDesc}>Pick a PDF document or image file</Text>
            </View>
            <View style={styles.sourceChevronWrap}>
              <Ionicons name="chevron-forward" size={ms(14)} color="#FCA5A5" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.sourceCancelBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.sourceCancelText}>Cancel</Text>
          </TouchableOpacity>
        </LinearGradient>
      </TouchableOpacity>
    </TouchableOpacity>
  </Modal>
);

const SuccessModal = ({ visible, onClose }) => (
  <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
    <View style={styles.modalOverlay}>
      <LinearGradient
        colors={['#1E0808', '#110606', '#0B0B0B']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.successModalContent}
      >
        <View style={styles.successIconOuter}>
          <View style={styles.successIconCircle}>
            <Ionicons name="checkmark-circle" size={wp(8)} color="#22C55E" />
          </View>
        </View>
        <Text style={styles.successTitle}>Application Submitted!</Text>
        <Text style={styles.successSub}>Your application is under review. It takes about 12-24 hours.</Text>
        <TouchableOpacity style={styles.successBtnWrap} onPress={onClose} activeOpacity={0.85}>
          <LinearGradient
            colors={['#22C55E', '#16A34A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.successBtn}
          >
            <Text style={styles.successBtnText}>Got it</Text>
          </LinearGradient>
        </TouchableOpacity>
      </LinearGradient>
    </View>
  </Modal>
);

function MiniWaveform({ isActive, barCount = 25 }) {
  const [bars, setBars] = useState(() => Array.from({ length: barCount }, () => Math.random() * 0.7 + 0.2));

  useEffect(() => {
    if (!isActive) return;
    const id = setInterval(() => setBars(Array.from({ length: barCount }, () => Math.random() * 0.8 + 0.1)), 120);
    return () => clearInterval(id);
  }, [isActive, barCount]);

  useEffect(() => {
    if (!isActive) setBars(Array.from({ length: barCount }, () => Math.random() * 0.3 + 0.1));
  }, [isActive, barCount]);

  return (
    <View style={styles.miniWaveform}>
      {bars.map((h, i) => (
        <View key={i} style={{ width: 2, height: `${h * 100}%`, borderRadius: 1, backgroundColor: isActive ? '#EF4444' : '#6B7280', opacity: isActive ? 0.9 : 0.5 }} />
      ))}
    </View>
  );
}

export default function ListenerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [listenerStatus, setListenerStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showLogoutPopup, setShowLogoutPopup] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [showSwitchRolePopup, setShowSwitchRolePopup] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingUri, setRecordingUri] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [soundInstance, setSoundInstance] = useState(null);
  const [recordingState, setRecordingState] = useState('idle');
  const [selectedDocs, setSelectedDocs] = useState({ aadhar: null, pan: null, voter: null });
  const [pickerSlot, setPickerSlot] = useState(null);
  const [showLegalModal, setShowLegalModal] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const timerRef = useRef(null);
  const autoStopTimerRef = useRef(null);
  const durationRef = useRef(0);
  const isRecordingRef = useRef(false);
  const soundInstanceRef = useRef(null);

  const activeSample = languageSamples.find((l) => l.language === selectedLanguage);
  const sentence = activeSample ? activeSample.text : languageSamples[0].text;

  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const formatTime = (ms) => {
    const secs = Math.floor(ms / 1000);
    return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  };

  useEffect(() => {
    const loadLanguage = async () => {
      try {
        const savedLang = await AsyncStorage.getItem('userLanguage');
        if (savedLang) setSelectedLanguage(savedLang);
        else setSelectedLanguage('Hindi');
      } catch (e) { setSelectedLanguage('Hindi'); }
    };
    loadLanguage();
    return () => {
      if (isRecordingRef.current) audioRecorder.stop().catch(() => {});
      if (soundInstanceRef.current) {
        soundInstanceRef.current.pause?.();
        soundInstanceRef.current.remove?.();
        soundInstanceRef.current = null;
      }
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoStopTimerRef.current) clearTimeout(autoStopTimerRef.current);
    };
  }, [audioRecorder]);

  const stopRecording = useCallback(async () => {
    if (!isRecordingRef.current) return;
    try {
      const stopRes = await audioRecorder.stop();
      const recordedUri = stopRes?.url || audioRecorder.uri;
      if (recordedUri) setRecordingUri(recordedUri);
      isRecordingRef.current = false;
      setIsRecording(false);
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      if (autoStopTimerRef.current) { clearTimeout(autoStopTimerRef.current); autoStopTimerRef.current = null; }
      if (Platform.OS !== 'web') Vibration.vibrate(30);
    } catch (err) {}
  }, [audioRecorder]);

  const handleStopRecording = useCallback(() => {
    stopRecording().then(() => setRecordingState('review'));
  }, [stopRecording]);

  const startRecording = useCallback(async () => {
    if (isRecordingRef.current) return;
    try {
      setDropdownOpen(false);
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) { showToast('Microphone permission is required.', 'error'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
      audioRecorder.record();
      isRecordingRef.current = true;
      setIsRecording(true);
      setRecordingState('recording');
      durationRef.current = 0;
      setRecordingDuration(0);
      if (Platform.OS !== 'web') Vibration.vibrate(50);
      timerRef.current = setInterval(() => { durationRef.current += 100; setRecordingDuration(durationRef.current); }, 100);
      autoStopTimerRef.current = setTimeout(() => { handleStopRecording(); }, 20000);
    } catch (err) {
      isRecordingRef.current = false;
      Alert.alert('Error', 'Could not start recording. Check microphone permissions.');
    }
  }, [audioRecorder, handleStopRecording]);

  const playRecording = useCallback(async () => {
    if (!recordingUri) return;
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (soundInstance) {
        soundInstance.pause();
        soundInstance.remove?.();
      }
      const player = createAudioPlayer({ uri: recordingUri });
      soundInstanceRef.current = player;
      setSoundInstance(player);
      setIsPlaying(true);
      player.play();
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.playbackState === 'stopped' || (!status.playing && status.currentTime >= status.duration && status.duration > 0)) {
          setIsPlaying(false);
        }
      });
    } catch (err) {}
  }, [recordingUri, soundInstance]);

  const stopPlayback = useCallback(async () => {
    if (soundInstance) {
      soundInstance.pause();
      setIsPlaying(false);
    }
  }, [soundInstance]);

  const deleteRecording = useCallback(() => {
    if (soundInstance) {
      soundInstance.pause();
      soundInstance.remove?.();
      soundInstanceRef.current = null;
      setSoundInstance(null);
    }
    setIsPlaying(false);
    setRecordingUri(null);
    setRecordingDuration(0);
    setRecordingState('idle');
  }, [soundInstance]);

  const assignSelectedDoc = useCallback((docKey, asset) => {
    if (!asset?.uri) return;
    const meta = resolveDocMeta(asset, docKey);
    if (!meta.isPdf && !meta.isImage) {
      showToast('Please select a valid image (JPG/PNG) or PDF file.', 'error');
      return;
    }
    if (meta.size > MAX_DOC_BYTES) {
      showToast('Document size must be 10 MB or less.', 'error');
      return;
    }
    setSelectedDocs((prev) => ({ ...prev, [docKey]: meta }));
  }, []);

  const handleOpenDocPicker = useCallback(async (docKey) => {
    if (uploading) return;
    if (Platform.OS === 'web') {
      try {
        const res = await DocumentPicker.getDocumentAsync({
          type: ['image/*', 'application/pdf'],
          copyToCacheDirectory: true,
        });
        if (!res.canceled && res.assets?.[0]) {
          assignSelectedDoc(docKey, res.assets[0]);
        }
      } catch {
        showToast('Unable to pick document.', 'error');
      }
      return;
    }
    setPickerSlot(docKey);
  }, [uploading, assignSelectedDoc]);

  const handlePickFromCamera = useCallback(async () => {
    const slot = pickerSlot;
    setPickerSlot(null);
    if (!slot) return;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showToast('Camera permission is required to capture documents.', 'error');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        assignSelectedDoc(slot, res.assets[0]);
      }
    } catch {
      showToast('Could not open camera.', 'error');
    }
  }, [pickerSlot, assignSelectedDoc]);

  const handlePickFromGallery = useCallback(async () => {
    const slot = pickerSlot;
    setPickerSlot(null);
    if (!slot) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('Gallery permission is required to pick an image.', 'error');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        assignSelectedDoc(slot, res.assets[0]);
      }
    } catch {
      showToast('Could not open photo gallery.', 'error');
    }
  }, [pickerSlot, assignSelectedDoc]);

  const handlePickPdfOrFile = useCallback(async () => {
    const slot = pickerSlot;
    setPickerSlot(null);
    if (!slot) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        assignSelectedDoc(slot, res.assets[0]);
      }
    } catch {
      showToast('Could not open file picker.', 'error');
    }
  }, [pickerSlot, assignSelectedDoc]);

  const handleRemoveDoc = useCallback((docKey) => {
    setSelectedDocs((prev) => ({ ...prev, [docKey]: null }));
  }, []);

  const performUploadAndApply = useCallback(async () => {
    setShowLegalModal(false);
    setUploading(true);
    try {
      if (!recordingUri) { showToast('Please record a voice sample first.', 'error'); setUploading(false); return; }
      if (!selectedDocs.aadhar || !selectedDocs.pan) {
        showToast('Aadhar Card and PAN Card are mandatory.', 'error');
        setUploading(false);
        return;
      }

      // 1. Upload voice sample
      const isWeb = Platform.OS === 'web';
      const contentType = isWeb ? 'audio/webm' : 'audio/mp4';
      const ext = isWeb ? 'webm' : 'm4a';
      const audioUrlRes = await userAPI.getUploadUrl(contentType, ext, 'listener_intros');
      const { uploadUrl: audioUploadUrl, fileUrl: audioFileUrl } = audioUrlRes.data;
      await uploadFileToPresignedUrl(recordingUri, audioUploadUrl, contentType, 'intro audio');

      // 2. Upload selected verification documents (Aadhar, PAN, and optional Voter Card)
      const uploadedDocs = [];
      for (const slot of VERIFICATION_DOCS) {
        const doc = selectedDocs[slot.key];
        if (!doc) continue;
        const urlRes = await userAPI.getUploadUrl(doc.mimeType, doc.ext, 'listener_documents');
        const { uploadUrl, fileUrl } = urlRes.data;
        const uploadedSize = await uploadFileToPresignedUrl(doc.uri, uploadUrl, doc.mimeType, slot.label);
        uploadedDocs.push({
          docType: slot.key,
          label: slot.label,
          fileName: doc.name,
          fileUrl,
          fileType: doc.mimeType,
          size: uploadedSize || doc.size || 0,
        });
      }

      // 3. Submit application with intro audio + docs + confirmed legal disclaimer
      const applyRes = await userAPI.applyAsListener({
        introAudioUrl: audioFileUrl,
        documents: uploadedDocs,
        legalDisclaimerAccepted: true,
      });
      await AsyncStorage.setItem('listenerStatus', 'pending');
      await AsyncStorage.removeItem('useAppAsUser');
      await AsyncStorage.removeItem('hasDismissedRejection');
      try {
        const existingUserStr = await AsyncStorage.getItem('user');
        if (existingUserStr) {
          const parsedUser = JSON.parse(existingUserStr);
          const uid = parsedUser._id || parsedUser.id;
          if (uid) await AsyncStorage.removeItem(`hasDismissedRejection_${uid}`);
          const submittedAt =
            applyRes?.data?.submittedAt ||
            applyRes?.data?.updatedAt ||
            applyRes?.data?.createdAt ||
            new Date().toISOString();
          parsedUser.listener = {
            ...(parsedUser.listener || {}),
            status: 'pending',
            submittedAt,
            createdAt: applyRes?.data?.createdAt || parsedUser.listener?.createdAt || submittedAt,
            updatedAt: applyRes?.data?.updatedAt || submittedAt,
            rejectionReason: '',
          };
          await AsyncStorage.setItem('user', JSON.stringify(parsedUser));
        }
      } catch {}
      setRejectionReason('');
      setListenerStatus('pending');
      if (soundInstance) {
        soundInstance.pause?.();
        soundInstance.remove?.();
        soundInstanceRef.current = null;
        setSoundInstance(null);
      }
      // Navigate to the new pending page after submission
      setTimeout(() => {
        router.replace(`/(profile)/listener-pending${fromProfile ? '?fromProfile=true' : ''}`);
      }, 1500);
      setShowSuccess(true);
    } catch (e) {
      showToast(e?.message || 'Failed to submit application.', 'error');
    } finally { setUploading(false); }
  }, [recordingUri, selectedDocs, soundInstance, fromProfile, router]);

  const handleRequestSubmit = useCallback(() => {
    if (uploading) return;
    if (!recordingUri) {
      showToast('Please record your voice sample first.', 'error');
      return;
    }
    if (!selectedDocs.aadhar && !selectedDocs.pan) {
      showToast('Please upload your Aadhar Card and PAN Card.', 'error');
      return;
    }
    if (!selectedDocs.aadhar) {
      showToast('Aadhar Card document is mandatory.', 'error');
      return;
    }
    if (!selectedDocs.pan) {
      showToast('PAN Card document is mandatory.', 'error');
      return;
    }
    setLegalAccepted(false);
    setShowLegalModal(true);
  }, [uploading, recordingUri, selectedDocs]);

  const confirmSwitchRole = async () => {
    setIsSwitching(true);
    try {
      try { socketService.disconnect(); } catch (e) {}
      const res = await userAPI.switchRole();
      if (res?.data) { await AsyncStorage.setItem('user', JSON.stringify(res.data)); await AsyncStorage.setItem('listenerStatus', 'approved'); }
      setShowSwitchRolePopup(false);
      setTimeout(async () => { await restartApp(); }, 300);
    } catch (err) { showToast(err.message || 'Failed to switch role.', 'error'); }
    finally { setIsSwitching(false); }
  };

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const status = await AsyncStorage.getItem('listenerStatus');
        setListenerStatus(status);
        const userStr = await AsyncStorage.getItem('user');
        let role = 'USER';
        if (userStr) { try { const userObj = JSON.parse(userStr); role = userObj.role || 'USER'; } catch (e) {} }
        if (status === 'approved' && role === 'LISTENER') { router.replace('/(listener)'); return; }
        else if (status === 'pending') { router.replace(`/(profile)/listener-pending${fromProfile ? '?fromProfile=true' : ''}`); return; }
        else if (status === 'rejected') {
          let userId = null;
          let storedReason = '';
          if (userStr) {
            try {
              const user = JSON.parse(userStr);
              userId = user._id || user.id;
              storedReason = (user.listener?.rejectionReason || '').trim();
            } catch (e) {}
          }
          if (storedReason) setRejectionReason(storedReason);
          try {
            const meRes = await authAPI.me();
            if (meRes?.data) {
              await AsyncStorage.setItem('user', JSON.stringify(meRes.data));
              const liveReason = (meRes.data.listener?.rejectionReason || '').trim();
              setRejectionReason(liveReason);
            }
          } catch (e) {}
          const dismissed = await AsyncStorage.getItem('hasDismissedRejection');
          const userDismissed = userId ? await AsyncStorage.getItem(`hasDismissedRejection_${userId}`) : null;
          if (dismissed !== 'true' && userDismissed !== 'true') { router.replace('/(auth)/verification-failed'); return; }
          showToast('Your previous application was rejected. Please re-record your voice sample and upload documents to try again.', 'error');
        }
      } catch (e) {}
      setLoading(false);
    };
    checkStatus();
  }, [fromProfile]);

  const handleRefresh = async () => {
    try {
      const res = await authAPI.me();
      if (res?.data) {
        const userObj = res.data;
        if (userObj.role === 'LISTENER') { await AsyncStorage.setItem('listenerStatus', 'approved'); await AsyncStorage.setItem('user', JSON.stringify(userObj)); router.replace('/(listener)'); }
        else if (userObj.listener?.status === 'rejected') {
          await AsyncStorage.setItem('listenerStatus', 'rejected');
          await AsyncStorage.setItem('user', JSON.stringify(userObj));
          setRejectionReason((userObj.listener?.rejectionReason || '').trim());
          router.replace('/(auth)/verification-failed');
        }
        else if (userObj.listener?.status === 'pending') { router.replace(`/(profile)/listener-pending${fromProfile ? '?fromProfile=true' : ''}`); }
        else { if (userObj.listener?.status) { await AsyncStorage.setItem('listenerStatus', userObj.listener.status); setListenerStatus(userObj.listener.status); } showToast('Application still under review.', 'warning'); }
      }
    } catch (err) { showToast('Failed to refresh.', 'error'); }
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await AsyncStorage.multiRemove(['userToken', 'token', 'user', 'listenerStatus', 'isAdmin', 'userGender', 'userAvatarIndex', 'userName']);
      try { await authAPI.logout(); } catch (apiErr) {}
      setShowLogoutPopup(false);
      setTimeout(() => router.replace('/welcome'), 300);
    } catch (err) { showToast('Failed to logout.', 'error'); setShowLogoutPopup(false); }
    finally { setLoggingOut(false); }
  };

  const params = useLocalSearchParams();
  const fromProfile = params?.fromProfile === 'true';

  const handleBack = useCallback(() => {
    if (fromProfile) {
      router.replace('/(tabs)/profile');
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/role-selection');
    }
  }, [fromProfile, router]);

  useEffect(() => {
    const backAction = () => { handleBack(); return true; };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [handleBack]);

  if (loading) return <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}><StatusBar style="light" /></View>;

  const showVoiceSection = !listenerStatus || listenerStatus === 'rejected';
  const activePickerMeta = VERIFICATION_DOCS.find((d) => d.key === pickerSlot);
  const canSubmit = Boolean(recordingUri && selectedDocs.aadhar && selectedDocs.pan);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <SuccessModal visible={showSuccess} onClose={() => setShowSuccess(false)} />
      <LegalDisclaimerModal
        visible={showLegalModal}
        accepted={legalAccepted}
        onToggleAccept={() => setLegalAccepted((v) => !v)}
        onCancel={() => setShowLegalModal(false)}
        onConfirm={() => {
          if (legalAccepted) performUploadAndApply();
        }}
      />
      <DocSourceModal
        visible={!!pickerSlot}
        docLabel={activePickerMeta?.label || 'Document'}
        onClose={() => setPickerSlot(null)}
        onPickCamera={handlePickFromCamera}
        onPickGallery={handlePickFromGallery}
        onPickFile={handlePickPdfOrFile}
      />
      <LinearGradient colors={['transparent', '#1A0000', '#3D0000']} locations={[0, 0.6, 1]} style={styles.bottomGradient} />
      {COIN_POSITIONS.map((pos, i) => (<FloatingCoin key={i} style={pos} delay={i * 300} />))}

      {/* Header */}
      <View style={[styles.headerContainer, { top: insets.top + vs(6) }]} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleBack}
          activeOpacity={0.7}
        >
          <><Ionicons name="chevron-back" size={18} color="#fff" /><Text style={styles.backText}>Back</Text></>
        </TouchableOpacity>

      </View>

      {/* Scrollable Application Form */}
      <ScrollView
        style={styles.topContent}
        contentContainerStyle={[
          styles.scrollContentContainer,
          { paddingTop: insets.top + vs(32), paddingBottom: insets.bottom + vs(110) },
        ]}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >

        <>
          <View style={styles.centeredHeader}>
            <Text style={styles.tagline}>Talk. Connect. Earn</Text>
            <Text style={styles.heading}>Earn While You Listen!</Text>
          </View>

          <View style={styles.illustrationRow}>
            <Image source={require('../../images/person_laptop.png')} style={styles.illustration} resizeMode="contain" />
            <View style={styles.badgesContainer}>
              <View style={styles.badge}>
                <Ionicons name="people" size={12} color="#9CA3AF" />
                <View><Text style={styles.badgeTitle}>1 Lakhs+ Listeners</Text><Text style={styles.badgeSub}>and Growing</Text></View>
              </View>
              <View style={styles.badge}>
                <Ionicons name="location" size={12} color="#9CA3AF" />
                <View><Text style={styles.badgeTitle}>Work from</Text><Text style={styles.badgeSub}>anywhere</Text></View>
              </View>
            </View>
          </View>
        </>

        {listenerStatus === 'rejected' && rejectionReason ? (
          <View style={styles.rejectionBanner}>
            <View style={styles.rejectionBannerIcon}>
              <Ionicons name="alert-circle-outline" size={ms(16)} color="#F87171" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rejectionBannerLabel}>Previous Application Feedback</Text>
              <Text style={styles.rejectionBannerText}>{rejectionReason}</Text>
            </View>
          </View>
        ) : null}

        {showVoiceSection && (
          <View style={styles.voiceSection}>
            <Text style={styles.sectionTitle}>1. Voice Identification</Text>
            <Text style={styles.sectionDesc}>Select language and read the sentence to verify your voice.</Text>

            {/* Dropdown */}
            <View style={styles.dropdownWrapper}>
              <TouchableOpacity style={styles.dropdownCard} activeOpacity={0.8} onPress={() => setDropdownOpen(!dropdownOpen)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dropdownLabel}>Select Language</Text>
                  <Text style={styles.dropdownSelected}>{selectedLanguage}</Text>
                </View>
                <Ionicons name={dropdownOpen ? 'chevron-up' : 'chevron-down'} size={wp(4)} color="#9CA3AF" />
              </TouchableOpacity>
              {dropdownOpen && (
                <View style={styles.dropdownMenu}>
                  <ScrollView
                    style={styles.dropdownScroll}
                    contentContainerStyle={styles.languageGrid}
                    nestedScrollEnabled
                    bounces={false}
                    showsVerticalScrollIndicator={false}
                  >
                    {languageSamples.map((item) => {
                      const isActive = item.language === selectedLanguage;
                      return (
                        <TouchableOpacity
                          key={item.language}
                          style={[styles.languageGridItem, isActive && styles.languageGridItemActive]}
                          onPress={() => { setSelectedLanguage(item.language); setDropdownOpen(false); }}
                        >
                          <Text style={[styles.languageGridText, isActive && styles.languageGridTextActive]}>{item.language}</Text>
                          {isActive && <Ionicons name="checkmark" size={wp(3.5)} color="#FFD700" />}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* Sentence Card */}
            <View style={styles.sentenceCard}>
              <View style={styles.sentenceHeader}>
                <View style={styles.sentenceIconWrap}><Ionicons name="mic" size={wp(3.5)} color="#EF4444" /></View>
                <Text style={styles.sentenceLabel}>Sentence to Read</Text>
              </View>
              <Text style={styles.sentenceText}>{sentence}</Text>
              <View style={styles.sentenceDivider} />
              <View style={styles.sentenceFooter}>
                <Ionicons name="information-circle-outline" size={wp(3.5)} color="#6B7280" />
                <Text style={styles.sentenceHint}>Record a clear voice sample in your selected language.</Text>
              </View>
            </View>

            {/* Voice Recording Controls (inline so user can also upload docs right below) */}
            {recordingState === 'idle' && (
              <TouchableOpacity style={styles.startRecordBtn} activeOpacity={0.85} onPress={startRecording}>
                <Ionicons name="mic" size={ms(17)} color="#fff" />
                <Text style={styles.startRecordBtnText}>Start Voice Recording</Text>
              </TouchableOpacity>
            )}

            {recordingState === 'recording' && (
              <View style={styles.recordingBox}>
                <View style={styles.recordingIndicator}>
                  <View style={styles.recDot} />
                  <Text style={styles.recIndicatorText}>Recording... {formatTime(recordingDuration)}</Text>
                </View>
                <TouchableOpacity style={styles.stopRecordBtn} activeOpacity={0.85} onPress={handleStopRecording}>
                  <View style={styles.stopBtnSquare} />
                  <Text style={styles.stopRecordBtnText}>Stop Recording</Text>
                </TouchableOpacity>
              </View>
            )}

            {recordingState === 'review' && (
              <View style={styles.reviewUI}>
                <View style={styles.reviewHeaderRow}>
                  <Text style={styles.reviewTitle}>Your Voice Recording</Text>
                  <TouchableOpacity style={styles.inlineReRecordBtn} onPress={deleteRecording} activeOpacity={0.75}>
                    <Ionicons name="refresh" size={ms(12)} color="#D1D5DB" />
                    <Text style={styles.inlineReRecordText}>Re-record</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.reviewBar}>
                  <TouchableOpacity style={styles.playBtn} onPress={isPlaying ? stopPlayback : playRecording}>
                    <Ionicons name={isPlaying ? 'pause' : 'play'} size={wp(4.5)} color="#fff" />
                  </TouchableOpacity>
                  <View style={styles.reviewWaveSection}>
                    <MiniWaveform isActive={isPlaying} barCount={25} />
                    <Text style={styles.reviewDuration}>{formatTime(recordingDuration)}</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Verification Documents Section */}
        {listenerStatus === 'rejected' && rejectionReason ? (
          <View style={styles.rejectionBanner}>
            <View style={styles.rejectionBannerIcon}>
              <Ionicons name="alert-circle-outline" size={ms(16)} color="#F87171" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rejectionBannerLabel}>Previous Application Feedback</Text>
              <Text style={styles.rejectionBannerText}>{rejectionReason}</Text>
            </View>
          </View>
        ) : null}

        {showVoiceSection && (
          <View style={styles.docsSection}>
            <Text style={styles.sectionTitle}>2. Identity Verification</Text>
            <Text style={styles.sectionDesc}>
              Upload clear photos or PDFs. Aadhar Card and PAN Card are mandatory; Voter Card is optional.
            </Text>

            <View style={styles.docsList}>
              {VERIFICATION_DOCS.map((docMeta) => {
                const picked = selectedDocs[docMeta.key];
                return (
                  <View
                    key={docMeta.key}
                    style={[styles.docCard, picked && styles.docCardUploaded]}
                  >
                    <View style={styles.docCardHeader}>
                      <View style={styles.docCardTitleRow}>
                        <View style={[styles.docIconBadge, picked && styles.docIconBadgeUploaded]}>
                          <Ionicons
                            name={picked ? 'checkmark-circle' : docMeta.icon}
                            size={ms(16)}
                            color={picked ? '#22C55E' : '#F87171'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docTitle}>{docMeta.label}</Text>
                          <Text style={styles.docHint}>{docMeta.hint}</Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.docBadge,
                          picked
                            ? styles.docBadgeUploaded
                            : docMeta.required
                              ? styles.docBadgeRequired
                              : styles.docBadgeOptional,
                        ]}
                      >
                        <Text
                          style={[
                            styles.docBadgeText,
                            picked
                              ? styles.docBadgeTextUploaded
                              : docMeta.required
                                ? styles.docBadgeTextRequired
                                : styles.docBadgeTextOptional,
                          ]}
                        >
                          {picked ? 'Attached' : docMeta.required ? 'Required' : 'Optional'}
                        </Text>
                      </View>
                    </View>

                    {picked ? (
                      <View style={styles.docPreviewRow}>
                        {picked.isImage ? (
                          <Image source={{ uri: picked.uri }} style={styles.docThumb} resizeMode="cover" />
                        ) : (
                          <View style={styles.docPdfThumb}>
                            <Ionicons name="document-text" size={ms(20)} color="#F87171" />
                            <Text style={styles.docPdfTag}>PDF</Text>
                          </View>
                        )}
                        <View style={styles.docFileInfo}>
                          <Text style={styles.docFileName} numberOfLines={1}>{picked.name}</Text>
                          <Text style={styles.docFileMeta}>
                            {picked.isPdf ? 'PDF Document' : 'Image'}
                            {picked.size ? ` • ${formatDocSize(picked.size)}` : ''}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.docChangeBtn}
                          onPress={() => handleOpenDocPicker(docMeta.key)}
                          disabled={uploading}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.docChangeBtnText}>Replace</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.docRemoveBtn}
                          onPress={() => handleRemoveDoc(docMeta.key)}
                          disabled={uploading}
                          activeOpacity={0.75}
                        >
                          <Ionicons name="trash-outline" size={ms(15)} color="#F87171" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.docUploadBtn}
                        onPress={() => handleOpenDocPicker(docMeta.key)}
                        disabled={uploading}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="cloud-upload-outline" size={ms(16)} color="#E5E7EB" />
                        <Text style={styles.docUploadBtnText}>Upload {docMeta.label} (Image / PDF)</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Submit Bar */}
      {showVoiceSection && (
        <View style={[styles.bottomBtnContainer, { paddingBottom: insets.bottom + vs(12) }]}>
          <View style={styles.checklistRow}>
            <Text style={[styles.checklistPill, recordingUri && styles.checklistPillDone]}>
              {recordingUri ? '✓ Voice' : '○ Voice'}
            </Text>
            <Text style={styles.checklistDot}>•</Text>
            <Text style={[styles.checklistPill, selectedDocs.aadhar && styles.checklistPillDone]}>
              {selectedDocs.aadhar ? '✓ Aadhar' : '○ Aadhar'}
            </Text>
            <Text style={styles.checklistDot}>•</Text>
            <Text style={[styles.checklistPill, selectedDocs.pan && styles.checklistPillDone]}>
              {selectedDocs.pan ? '✓ PAN' : '○ PAN'}
            </Text>
            <Text style={styles.checklistDot}>•</Text>
            <Text style={[styles.checklistPill, selectedDocs.voter && styles.checklistPillDone]}>
              {selectedDocs.voter ? '✓ Voter' : 'Voter (Opt)'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.submitBtn, !canSubmit && styles.submitBtnIncomplete]}
            onPress={handleRequestSubmit}
            disabled={uploading}
            activeOpacity={0.85}
          >
            {uploading ? (
              <ActivityIndicator color={canSubmit ? '#000' : '#fff'} size="small" />
            ) : (
              <Text style={[styles.submitBtnText, !canSubmit && styles.submitBtnTextIncomplete]}>
                Submit & Apply
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}



      {/* Approved State */}
      {listenerStatus === 'approved' && (
        <View style={[styles.bottomBtnContainer, { paddingBottom: insets.bottom + vs(12) }]}>
          <TouchableOpacity style={styles.approvedBtn} onPress={() => setShowSwitchRolePopup(true)}>
            <Text style={styles.approvedBtnText}>Switch to Listener Profile</Text>
          </TouchableOpacity>
        </View>
      )}

      <LogoutPopup visible={showLogoutPopup} onCancel={() => setShowLogoutPopup(false)} onConfirm={confirmLogout} loading={loggingOut} />
      <ToastNotification visible={toast.visible} message={toast.message} type={toast.type} onDismiss={() => setToast(prev => ({ ...prev, visible: false }))} />
      <ConfirmSwitchRolePopup visible={showSwitchRolePopup} targetRole="LISTENER" onConfirm={confirmSwitchRole} onCancel={() => setShowSwitchRolePopup(false)} loading={isSwitching} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  bottomGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: SCREEN_HEIGHT * 0.35 },
  headerContainer: { position: 'absolute', left: 0, right: 0, height: vs(36), zIndex: 9999, paddingHorizontal: s(16) },
  backBtn: { position: 'absolute', left: s(16), zIndex: 10000, flexDirection: 'row', alignItems: 'center', gap: 3 },
  backText: { fontSize: ms(12), color: '#fff', fontFamily: 'Inter_500Medium' },
  refreshBtn: { position: 'absolute', right: s(16), zIndex: 10000, flexDirection: 'row', alignItems: 'center', gap: 3 },
  logoutBtnPending: { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)', borderRadius: 20, paddingHorizontal: s(12), paddingVertical: vs(8), gap: 4 },

  topContent: { flex: 1, zIndex: 10 },
  scrollContentContainer: { paddingHorizontal: s(16) },
  centeredHeader: { alignItems: 'center', marginBottom: vs(4) },
  tagline: { fontSize: ms(12), color: '#FFFFFF', fontFamily: 'Inter_500Medium', letterSpacing: 1, marginBottom: vs(2), textAlign: 'center' },
  heading: { fontSize: ms(17), fontWeight: '900', color: '#fff', fontFamily: 'Inter_900Black', textAlign: 'center', marginBottom: vs(4) },

  illustrationRow: { flexDirection: 'row', alignItems: 'center', width: '100%', height: SCREEN_HEIGHT * 0.19, marginBottom: vs(8) },
  illustration: { width: '55%', height: '100%' },
  badgesContainer: { flex: 1, gap: vs(5), paddingLeft: s(6) },
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1A1A', borderRadius: 8, paddingHorizontal: s(6), paddingVertical: vs(4), gap: 5, borderWidth: 1, borderColor: '#2A2A2A' },
  badgeTitle: { fontSize: ms(9), color: '#E5E7EB', fontFamily: 'Inter_700Bold' },
  badgeSub: { fontSize: ms(8), color: '#9CA3AF', fontFamily: 'Inter_400Regular' },

  voiceSection: { width: '100%', marginBottom: vs(18) },
  rejectionBanner: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: s(10), backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)', borderRadius: ms(12), padding: s(12), marginBottom: vs(14) },
  rejectionBannerIcon: { width: wp(7.5), height: wp(7.5), borderRadius: wp(3.75), backgroundColor: 'rgba(239, 68, 68, 0.16)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.28)', alignItems: 'center', justifyContent: 'center', marginTop: vs(1) },
  rejectionBannerLabel: { fontSize: ms(11), color: '#FCA5A5', fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: vs(2) },
  rejectionBannerText: { fontSize: ms(12.5), color: '#FEE2E2', lineHeight: ms(18), fontFamily: 'Inter_500Medium' },
  sectionTitle: { fontSize: ms(16), fontFamily: 'Inter_700Bold', fontWeight: '700', color: '#fff', marginBottom: vs(4) },
  sectionDesc: { fontSize: ms(12.5), color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginBottom: vs(10), lineHeight: ms(17) },

  dropdownWrapper: { width: '100%', marginBottom: vs(8), zIndex: 100 },
  dropdownCard: { width: '100%', height: vs(50), backgroundColor: '#141414', borderRadius: 10, borderWidth: 1, borderColor: '#2B2B2B', flexDirection: 'row', alignItems: 'center', paddingHorizontal: s(14) },
  dropdownLabel: { fontSize: ms(10.5), color: '#6B7280', fontFamily: 'Inter_400Regular', marginBottom: 2 },
  dropdownSelected: { fontSize: ms(13.5), color: '#fff', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  dropdownMenu: { position: 'absolute', top: vs(48), left: 0, right: 0, backgroundColor: '#1A1A1A', borderRadius: 12, borderWidth: 1, borderColor: '#333', padding: s(8), zIndex: 200, elevation: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10 },
  dropdownScroll: { maxHeight: vs(240), zIndex: 200 },
  languageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: s(6) },
  languageGridItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: vs(8), paddingHorizontal: s(10), backgroundColor: '#252525', borderRadius: 8, borderWidth: 1, borderColor: '#333', flexBasis: '47.5%' },
  languageGridItemActive: { backgroundColor: 'rgba(255,215,0,0.1)', borderColor: '#FFD700' },
  languageGridText: { fontSize: ms(12.5), color: '#D1D5DB', fontFamily: 'Inter_500Medium', flex: 1 },
  languageGridTextActive: { color: '#FFD700', fontFamily: 'Inter_700Bold' },

  sentenceCard: { width: '100%', backgroundColor: '#151515', borderRadius: 12, borderWidth: 1, borderColor: '#262626', padding: s(14), marginBottom: vs(10) },
  sentenceHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: vs(6) },
  sentenceIconWrap: { width: s(26), height: s(26), borderRadius: s(13), backgroundColor: 'rgba(239,68,68,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: s(8) },
  sentenceLabel: { fontSize: ms(13), color: '#fff', fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  sentenceText: { fontSize: ms(13.5), color: '#E5E7EB', fontFamily: 'Inter_400Regular', lineHeight: ms(19), marginBottom: vs(8) },
  sentenceDivider: { height: 1, backgroundColor: '#262626', marginBottom: vs(6) },
  sentenceFooter: { flexDirection: 'row', alignItems: 'center', gap: s(6) },
  sentenceHint: { flex: 1, fontSize: ms(11), color: '#6B7280', fontFamily: 'Inter_400Regular' },

  recordingBox: { gap: vs(8) },
  recordingIndicator: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(239,68,68,0.12)', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(239,68,68,0.28)', paddingHorizontal: s(12), paddingVertical: vs(8), gap: s(8) },
  recDot: { width: s(8), height: s(8), borderRadius: s(4), backgroundColor: '#EF4444' },
  recIndicatorText: { flex: 1, fontSize: ms(12), color: '#EF4444', fontFamily: 'Inter_600SemiBold' },

  reviewUI: { width: '100%', marginTop: vs(2) },
  reviewHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: vs(6) },
  reviewTitle: { fontSize: ms(12), color: '#22C55E', fontFamily: 'Inter_600SemiBold' },
  inlineReRecordBtn: { flexDirection: 'row', alignItems: 'center', gap: s(4), paddingHorizontal: s(10), paddingVertical: vs(4), borderRadius: 14, backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#2E2E2E' },
  inlineReRecordText: { fontSize: ms(11), color: '#D1D5DB', fontFamily: 'Inter_600SemiBold' },
  reviewBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1A1A', borderRadius: 12, padding: s(10), borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.35)' },
  playBtn: { width: s(34), height: s(34), borderRadius: s(17), backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' },
  reviewWaveSection: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: s(8) },
  reviewDuration: { fontSize: ms(11), fontFamily: 'Inter_600SemiBold', color: '#9CA3AF', marginLeft: s(8) },
  miniWaveform: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: vs(16), gap: 1 },

  docsSection: { width: '100%', marginBottom: vs(12) },
  docsList: { gap: vs(10) },
  docCard: { width: '100%', backgroundColor: '#141414', borderRadius: 12, borderWidth: 1, borderColor: '#262626', padding: s(12) },
  docCardUploaded: { borderColor: 'rgba(34, 197, 94, 0.4)', backgroundColor: '#121914' },
  docCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s(8), marginBottom: vs(10) },
  docCardTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: s(10) },
  docIconBadge: { width: s(32), height: s(32), borderRadius: s(9), backgroundColor: 'rgba(239, 68, 68, 0.12)', alignItems: 'center', justifyContent: 'center' },
  docIconBadgeUploaded: { backgroundColor: 'rgba(34, 197, 94, 0.15)' },
  docTitle: { fontSize: ms(13.5), color: '#fff', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  docHint: { fontSize: ms(10.5), color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: 1 },
  docBadge: { paddingHorizontal: s(8), paddingVertical: vs(3), borderRadius: 10, borderWidth: 1 },
  docBadgeRequired: { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: 'rgba(239, 68, 68, 0.3)' },
  docBadgeOptional: { backgroundColor: 'rgba(156, 163, 175, 0.1)', borderColor: 'rgba(156, 163, 175, 0.25)' },
  docBadgeUploaded: { backgroundColor: 'rgba(34, 197, 94, 0.14)', borderColor: 'rgba(34, 197, 94, 0.35)' },
  docBadgeText: { fontSize: ms(10), fontFamily: 'Inter_700Bold', fontWeight: '700' },
  docBadgeTextRequired: { color: '#F87171' },
  docBadgeTextOptional: { color: '#9CA3AF' },
  docBadgeTextUploaded: { color: '#4ADE80' },
  docUploadBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s(8), paddingVertical: vs(10), borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#374151', backgroundColor: '#1B1B1B' },
  docUploadBtnText: { fontSize: ms(12), color: '#E5E7EB', fontFamily: 'Inter_600SemiBold' },
  docPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: s(10), backgroundColor: '#1A1A1A', borderRadius: 10, padding: s(8), borderWidth: 1, borderColor: '#2A2A2A' },
  docThumb: { width: s(42), height: s(42), borderRadius: 8, backgroundColor: '#262626' },
  docPdfThumb: { width: s(42), height: s(42), borderRadius: 8, backgroundColor: 'rgba(239, 68, 68, 0.12)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)', alignItems: 'center', justifyContent: 'center' },
  docPdfTag: { fontSize: ms(8), color: '#F87171', fontFamily: 'Inter_700Bold', marginTop: 1 },
  docFileInfo: { flex: 1, minWidth: 0 },
  docFileName: { fontSize: ms(12), color: '#F3F4F6', fontFamily: 'Inter_600SemiBold' },
  docFileMeta: { fontSize: ms(10), color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: 2 },
  docChangeBtn: { paddingHorizontal: s(9), paddingVertical: vs(6), borderRadius: 8, backgroundColor: '#262626', borderWidth: 1, borderColor: '#374151' },
  docChangeBtnText: { fontSize: ms(10.5), color: '#E5E7EB', fontFamily: 'Inter_600SemiBold' },
  docRemoveBtn: { width: s(30), height: s(30), borderRadius: 8, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)', alignItems: 'center', justifyContent: 'center' },

  bottomBtnContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: s(16), zIndex: 20, paddingTop: vs(10), backgroundColor: 'rgba(10, 0, 0, 0.94)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  checklistRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: s(5), marginBottom: vs(8) },
  checklistPill: { fontSize: ms(10.5), color: '#9CA3AF', fontFamily: 'Inter_600SemiBold' },
  checklistPillDone: { color: '#4ADE80' },
  checklistDot: { fontSize: ms(10), color: '#4B5563' },
  startRecordBtn: { width: '100%', height: vs(46), borderRadius: 23, backgroundColor: '#EF4444', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  startRecordBtnText: { fontSize: ms(13.5), color: '#fff', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  stopRecordBtn: { width: '100%', height: vs(46), borderRadius: 23, backgroundColor: '#374151', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  stopRecordBtnText: { fontSize: ms(13.5), color: '#fff', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  stopBtnSquare: { width: 14, height: 14, borderRadius: 3, backgroundColor: '#EF4444' },
  submitBtn: { width: '100%', height: vs(48), borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  submitBtnIncomplete: { backgroundColor: '#262626', borderWidth: 1, borderColor: '#3A3A3A' },
  submitBtnText: { fontSize: ms(13.5), color: '#000', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  submitBtnTextIncomplete: { color: '#D1D5DB' },


  approvedBtn: { backgroundColor: '#7C3AED', borderRadius: 24, paddingVertical: vs(12), alignItems: 'center' },
  approvedBtnText: { fontSize: ms(13), color: '#fff', fontFamily: 'Inter_700Bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: wp(5) },
  successModalContent: { width: wp(88), borderRadius: ms(22), padding: wp(6), alignItems: 'center', borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.3)' },
  successIconOuter: { width: wp(20), height: wp(20), borderRadius: wp(10), backgroundColor: 'rgba(34, 197, 94, 0.09)', borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.22)', justifyContent: 'center', alignItems: 'center', marginBottom: vs(14) },
  successIconCircle: { width: wp(15), height: wp(15), borderRadius: wp(7.5), backgroundColor: 'rgba(34, 197, 94, 0.18)', borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.35)', justifyContent: 'center', alignItems: 'center' },
  successTitle: { fontSize: ms(19), fontWeight: '800', color: '#fff', marginBottom: vs(8), textAlign: 'center', fontFamily: 'Inter_800ExtraBold' },
  successSub: { fontSize: ms(13), color: '#D1D5DB', textAlign: 'center', lineHeight: ms(19), marginBottom: vs(20), fontFamily: 'Inter_400Regular' },
  successBtnWrap: { width: '100%', borderRadius: vs(23), overflow: 'hidden' },
  successBtn: { width: '100%', height: vs(46), alignItems: 'center', justifyContent: 'center' },
  successBtnText: { color: '#fff', fontSize: ms(14), fontWeight: '700', fontFamily: 'Inter_700Bold' },

  legalModalContent: { width: wp(90), borderRadius: ms(22), padding: wp(5.5), alignItems: 'center', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.35)', position: 'relative' },
  legalCloseBtn: { position: 'absolute', top: wp(4), right: wp(4), width: wp(8), height: wp(8), borderRadius: wp(4), backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  legalIconOuter: { width: wp(17), height: wp(17), borderRadius: wp(8.5), backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.22)', justifyContent: 'center', alignItems: 'center', marginBottom: vs(10) },
  legalIconCircle: { width: wp(12.5), height: wp(12.5), borderRadius: wp(6.25), backgroundColor: 'rgba(239, 68, 68, 0.18)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.35)', justifyContent: 'center', alignItems: 'center' },
  legalTitle: { fontSize: ms(17), fontWeight: '800', color: '#fff', marginBottom: vs(12), textAlign: 'center', fontFamily: 'Inter_800ExtraBold', paddingHorizontal: wp(4) },
  legalDeclarationBox: { width: '100%', backgroundColor: 'rgba(239, 68, 68, 0.08)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.26)', borderRadius: ms(14), padding: wp(3.5), marginBottom: vs(12), gap: vs(10) },
  legalDeclarationText: { fontSize: ms(12.2), color: '#F3F4F6', lineHeight: ms(18), fontFamily: 'Inter_400Regular' },
  legalDeclarationDivider: { height: 1, backgroundColor: 'rgba(239, 68, 68, 0.18)' },
  legalPenaltyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: s(9) },
  legalWarningIconWrap: { width: wp(7), height: wp(7), borderRadius: wp(3.5), backgroundColor: 'rgba(239, 68, 68, 0.16)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.28)', alignItems: 'center', justifyContent: 'center', marginTop: vs(1) },
  legalWarningText: { flex: 1, fontSize: ms(12), color: '#FECACA', lineHeight: ms(17.5), fontFamily: 'Inter_500Medium' },
  legalCheckboxCard: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: s(10), marginBottom: vs(16), padding: wp(3.2), borderRadius: ms(13), backgroundColor: '#141414', borderWidth: 1, borderColor: '#262626' },
  legalCheckboxCardActive: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.45)' },
  legalCheckbox: { width: wp(5.4), height: wp(5.4), borderRadius: ms(6), borderWidth: 1.5, borderColor: '#6B7280', alignItems: 'center', justifyContent: 'center', marginTop: vs(1), backgroundColor: '#1B1B1B' },
  legalCheckboxChecked: { backgroundColor: '#EF4444', borderColor: '#EF4444' },
  legalCheckboxLabel: { flex: 1, fontSize: ms(12), color: '#E5E7EB', lineHeight: ms(17.5), fontFamily: 'Inter_500Medium' },
  legalConfirmWrap: { width: '100%', borderRadius: vs(23), overflow: 'hidden' },
  legalConfirmWrapDisabled: { borderWidth: 1, borderColor: '#2E2E2E' },
  legalConfirmBtn: { width: '100%', height: vs(46), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s(6) },
  legalConfirmText: { fontSize: ms(13.5), color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontWeight: '700' },
  legalConfirmTextDisabled: { color: '#6B7280' },

  sourceSheetWrap: { width: wp(90), borderRadius: ms(22), overflow: 'hidden' },
  sourceSheet: { width: '100%', borderRadius: ms(22), paddingHorizontal: wp(4.5), paddingTop: vs(10), paddingBottom: wp(4.5), borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.32)' },
  sourceHandle: { alignSelf: 'center', width: wp(10), height: vs(4), borderRadius: vs(2), backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: vs(12) },
  sourceHeader: { flexDirection: 'row', alignItems: 'center', gap: s(10), marginBottom: vs(12) },
  sourceHeaderIcon: { width: wp(9.5), height: wp(9.5), borderRadius: wp(4.75), backgroundColor: 'rgba(239, 68, 68, 0.14)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)', alignItems: 'center', justifyContent: 'center' },
  sourceSheetTitle: { fontSize: ms(15.5), color: '#fff', fontFamily: 'Inter_700Bold' },
  sourceSheetSub: { fontSize: ms(11), color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: vs(1) },
  sourceCloseBtn: { width: wp(8), height: wp(8), borderRadius: wp(4), backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  sourceDivider: { height: 1, backgroundColor: 'rgba(239, 68, 68, 0.14)', marginBottom: vs(12) },
  sourceOption: { flexDirection: 'row', alignItems: 'center', gap: s(12), backgroundColor: '#141414', borderRadius: ms(14), padding: wp(3.2), borderWidth: 1, borderColor: '#262626', marginBottom: vs(9) },
  sourceOptionIcon: { width: wp(10.5), height: wp(10.5), borderRadius: wp(5.25), backgroundColor: 'rgba(239, 68, 68, 0.12)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)', alignItems: 'center', justifyContent: 'center' },
  sourceOptionTitle: { fontSize: ms(13.5), color: '#fff', fontFamily: 'Inter_600SemiBold' },
  sourceOptionDesc: { fontSize: ms(11), color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: vs(1) },
  sourceChevronWrap: { width: wp(6.5), height: wp(6.5), borderRadius: wp(3.25), backgroundColor: 'rgba(239, 68, 68, 0.1)', alignItems: 'center', justifyContent: 'center' },
  sourceCancelBtn: { marginTop: vs(4), height: vs(44), borderRadius: vs(22), backgroundColor: '#181818', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center' },
  sourceCancelText: { fontSize: ms(13), color: '#D1D5DB', fontFamily: 'Inter_600SemiBold' },
});
