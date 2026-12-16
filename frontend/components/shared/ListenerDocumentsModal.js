import { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Platform,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { File as ExpoFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { hp, wp, s, vs, ms } from '../../utils/responsive';
import { listenerAPI } from '../../utils/api';
import ToastNotification from './ToastNotification';

const DOC_META = {
  aadhar: { label: 'Aadhar Card', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.14)', border: 'rgba(59, 130, 246, 0.3)', order: 0 },
  pan: { label: 'PAN Card', color: '#C084FC', bg: 'rgba(168, 85, 247, 0.14)', border: 'rgba(168, 85, 247, 0.3)', order: 1 },
  voter: { label: 'Voter Card', color: '#34D399', bg: 'rgba(52, 211, 153, 0.14)', border: 'rgba(52, 211, 153, 0.3)', order: 2 },
};

const DOC_CHECKLIST = [
  { key: 'aadhar', label: 'Aadhar Card' },
  { key: 'pan', label: 'PAN Card' },
  { key: 'voter', label: 'Voter Card' },
];

const isImageDoc = (doc) => {
  const mime = (doc?.fileType || '').toLowerCase();
  const url = (doc?.fileUrl || doc?.fileName || '').toLowerCase();
  return mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp)(\?|$)/i.test(url);
};

const isPdfDoc = (doc) => {
  const mime = (doc?.fileType || '').toLowerCase();
  const url = (doc?.fileUrl || doc?.fileName || '').toLowerCase();
  return mime.includes('pdf') || /\.pdf(\?|$)/i.test(url);
};

const formatDocSize = (bytes) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDocDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

const getSafeDownloadName = (doc) => {
  const fallbackExt = isPdfDoc(doc) ? 'pdf' : isImageDoc(doc) ? 'jpg' : 'bin';
  const raw = (doc?.fileName || `${doc?.docType || 'document'}.${fallbackExt}`).trim();
  const sanitized = raw.replace(/[^a-zA-Z0-9._-]/g, '_');
  return sanitized.includes('.') ? sanitized : `${sanitized}.${fallbackExt}`;
};

export default function ListenerDocumentsModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [metaInfo, setMetaInfo] = useState({
    legalDisclaimerAccepted: false,
    submittedAt: null,
  });
  const [previewDoc, setPreviewDoc] = useState(null);
  const [brokenImages, setBrokenImages] = useState({});
  const [downloadingKey, setDownloadingKey] = useState(null);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const spinAnim = useRef(new Animated.Value(0)).current;

  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const fetchDocuments = useCallback(async () => {
    try {
      let payload = null;
      try {
        const res = await listenerAPI.getDocuments();
        payload = res?.data || {};
      } catch (docErr) {
        if (docErr?.status === 404) {
          const profRes = await listenerAPI.getMyProfile();
          payload = profRes?.data || {};
        } else {
          throw docErr;
        }
      }

      const list = Array.isArray(payload?.documents) ? payload.documents : [];
      const sorted = list.slice().sort((a, b) => {
        const oa = DOC_META[a.docType]?.order ?? 99;
        const ob = DOC_META[b.docType]?.order ?? 99;
        return oa - ob;
      });
      setDocuments(sorted);
      setBrokenImages({});
      setMetaInfo({
        legalDisclaimerAccepted: !!payload?.legalDisclaimerAccepted,
        submittedAt: payload?.submittedAt || payload?.createdAt || null,
      });
    } catch (err) {
      showToast(err?.message || 'Failed to load verification documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setPreviewDoc(null);
      setLoading(true);
      fetchDocuments();
    } else {
      setPreviewDoc(null);
    }
  }, [visible, fetchDocuments]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    spinAnim.setValue(0);
    Animated.timing(spinAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
    await fetchDocuments();
    setRefreshing(false);
  }, [refreshing, spinAnim, fetchDocuments]);

  const handleDownloadDoc = useCallback(async (doc) => {
    if (!doc?.fileUrl) return;
    const key = doc._id || doc.fileUrl;
    setDownloadingKey(key);
    try {
      const safeName = getSafeDownloadName(doc);
      if (Platform.OS === 'web') {
        try {
          const resp = await fetch(doc.fileUrl);
          if (!resp.ok) throw new Error('Download failed');
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = safeName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
          await Linking.openURL(doc.fileUrl);
        }
        showToast('Document download started.', 'success');
        return;
      }

      const destFile = new ExpoFile(Paths.cache, safeName);
      const downloaded = await ExpoFile.downloadFileAsync(doc.fileUrl, destFile, { idempotent: true });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(downloaded.uri, {
          mimeType: doc.fileType || undefined,
          dialogTitle: `Save or Open ${doc.fileName || 'Document'}`,
        });
      } else {
        await Linking.openURL(doc.fileUrl);
      }
    } catch {
      try {
        await Linking.openURL(doc.fileUrl);
      } catch {
        showToast('Unable to download document.', 'error');
      }
    } finally {
      setDownloadingKey(null);
    }
  }, []);

  const handleRequestClose = () => {
    if (previewDoc) {
      setPreviewDoc(null);
    } else {
      onClose?.();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="light" />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onClose} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={wp(6)} color="#fff" />
            <Text style={styles.headerTitle}>Documents</Text>
          </TouchableOpacity>
          <View style={styles.headerRight}>
            <View style={styles.readOnlyPill}>
              <Ionicons name="lock-closed-outline" size={ms(11)} color="#9CA3AF" />
              <Text style={styles.readOnlyPillText}>Read-Only</Text>
            </View>
            <TouchableOpacity onPress={handleRefresh} activeOpacity={0.7} style={styles.refreshBtn}>
              <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <Ionicons name="refresh" size={ms(19)} color="#9CA3AF" />
              </Animated.View>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + hp(4) }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#A78BFA" colors={['#A78BFA']} />
          }
        >
          {loading ? (
            <View style={{ paddingTop: hp(1.5) }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.skeletonCard, { opacity: 1 - i * 0.2 }]} />
              ))}
            </View>
          ) : (
            <>
              <View style={styles.summaryCard}>
                <View style={styles.summaryHeader}>
                  <View style={styles.summaryIconWrap}>
                    <Ionicons name="shield-checkmark-outline" size={ms(18)} color="#34D399" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.summaryTitle}>Verification Documents</Text>
                    <Text style={styles.summarySubtitle}>
                      Documents submitted during listener verification. You can preview or download copies here.
                    </Text>
                  </View>
                </View>

                <View style={styles.checklistRow}>
                  {DOC_CHECKLIST.map((item) => {
                    const present = documents.some((d) => d.docType === item.key);
                    return (
                      <View
                        key={item.key}
                        style={[styles.checklistChip, present ? styles.checklistChipOk : styles.checklistChipMissing]}
                      >
                        <Ionicons
                          name={present ? 'checkmark-circle' : 'remove-circle-outline'}
                          size={ms(12)}
                          color={present ? '#34D399' : '#9CA3AF'}
                        />
                        <Text style={[styles.checklistChipText, present && styles.checklistChipTextOk]}>
                          {item.label}: {present ? 'Uploaded' : 'Not Provided'}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {(metaInfo.legalDisclaimerAccepted || metaInfo.submittedAt) && (
                  <View style={styles.summaryFooter}>
                    {metaInfo.legalDisclaimerAccepted && (
                      <View style={styles.legalPill}>
                        <Ionicons name="checkmark-done" size={ms(12)} color="#34D399" />
                        <Text style={styles.legalPillText}>Legal Declaration Accepted</Text>
                      </View>
                    )}
                    {metaInfo.submittedAt && (
                      <Text style={styles.submittedText}>Submitted {formatDocDate(metaInfo.submittedAt)}</Text>
                    )}
                  </View>
                )}
              </View>

              {documents.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Ionicons name="folder-open-outline" size={ms(30)} color="#6B7280" />
                  </View>
                  <Text style={styles.emptyTitle}>No Verification Documents Found</Text>
                  <Text style={styles.emptyDesc}>
                    Documents uploaded during verification or added by support will appear here for read-only viewing and download.
                  </Text>
                </View>
              ) : (
                <View style={styles.docsList}>
                  {documents.map((doc) => {
                    const key = doc._id || doc.fileUrl;
                    const meta = DOC_META[doc.docType] || {
                      label: doc.label || 'Document',
                      color: '#A78BFA',
                      bg: 'rgba(168, 85, 247, 0.14)',
                      border: 'rgba(168, 85, 247, 0.3)',
                    };
                    const isImg = isImageDoc(doc);
                    const isPdf = isPdfDoc(doc);
                    const isBroken = !!brokenImages[key];
                    const isDownloading = downloadingKey === key;

                    return (
                      <View key={key} style={styles.docCard}>
                        <View style={styles.docCardHeader}>
                          <View style={[styles.docTypeBadge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
                            <Text style={[styles.docTypeBadgeText, { color: meta.color }]}>{meta.label}</Text>
                          </View>
                          <Text style={styles.docMetaRight}>
                            {doc.uploadedBy === 'Admin' ? 'Added by Admin' : 'Submitted by You'}
                            {doc.uploadedAt ? ` • ${formatDocDate(doc.uploadedAt)}` : ''}
                          </Text>
                        </View>

                        {isImg && !isBroken ? (
                          <TouchableOpacity
                            style={styles.imageThumbWrap}
                            activeOpacity={0.85}
                            onPress={() => setPreviewDoc(doc)}
                          >
                            <Image
                              source={{ uri: doc.fileUrl }}
                              style={styles.imageThumb}
                              resizeMode="cover"
                              onError={() => setBrokenImages((prev) => ({ ...prev, [key]: true }))}
                            />
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={[styles.filePreviewBox, isPdf && styles.filePreviewPdf]}
                            activeOpacity={0.8}
                            onPress={() => setPreviewDoc(doc)}
                          >
                            <Ionicons
                              name={isImg && isBroken ? 'image-outline' : 'document-text-outline'}
                              size={ms(24)}
                              color={isImg && isBroken ? '#9CA3AF' : isPdf ? '#F87171' : '#A78BFA'}
                            />
                            <Text style={[styles.filePreviewLabel, isPdf && { color: '#FCA5A5' }]}>
                              {isImg && isBroken
                                ? 'Preview unavailable — tap to open or download'
                                : isPdf
                                  ? 'PDF Document — tap to view'
                                  : 'Document File — tap to view'}
                            </Text>
                          </TouchableOpacity>
                        )}

                        <View style={styles.docInfoRow}>
                          <Text style={styles.docFileName} numberOfLines={1}>
                            {doc.fileName || meta.label}
                          </Text>
                          {formatDocSize(doc.size) ? (
                            <Text style={styles.docFileSize}>{formatDocSize(doc.size)}</Text>
                          ) : null}
                        </View>

                        <View style={styles.actionsRow}>
                          <TouchableOpacity
                            style={styles.viewBtn}
                            onPress={() => setPreviewDoc(doc)}
                            activeOpacity={0.8}
                          >
                            <Ionicons name="eye-outline" size={ms(16)} color="#A78BFA" />
                            <Text style={styles.viewBtnText}>View</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.downloadBtn, isDownloading && { opacity: 0.7 }]}
                            onPress={() => handleDownloadDoc(doc)}
                            disabled={isDownloading}
                            activeOpacity={0.8}
                          >
                            {isDownloading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <>
                                <Ionicons name="download-outline" size={ms(16)} color="#FFFFFF" />
                                <Text style={styles.downloadBtnText}>Download</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </ScrollView>

        {/* Inline Full-Screen Document Preview Overlay (avoids nested Modal glitches) */}
        {previewDoc && (
          <View style={[StyleSheet.absoluteFillObject, styles.modalOverlay]}>
            <View style={[styles.previewModalCard, { marginTop: insets.top + hp(2), marginBottom: insets.bottom + hp(2) }]}>
              <View style={styles.previewHeader}>
                <View style={{ flex: 1, marginRight: s(10) }}>
                  <Text style={styles.previewLabel}>
                    {DOC_META[previewDoc.docType]?.label || previewDoc.label || 'Document'}
                  </Text>
                  <Text style={styles.previewFileName} numberOfLines={1}>
                    {previewDoc.fileName || 'Verification Document'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewDoc(null)} activeOpacity={0.75}>
                  <Ionicons name="close" size={ms(18)} color="#E5E7EB" />
                </TouchableOpacity>
              </View>

              <View style={styles.previewBody}>
                {isImageDoc(previewDoc) && !brokenImages[previewDoc._id || previewDoc.fileUrl] ? (
                  <Image
                    source={{ uri: previewDoc.fileUrl }}
                    style={styles.fullPreviewImage}
                    resizeMode="contain"
                    onError={() => {
                      const k = previewDoc._id || previewDoc.fileUrl;
                      setBrokenImages((prev) => ({ ...prev, [k]: true }));
                    }}
                  />
                ) : (
                  <View style={styles.nonImagePreview}>
                    <View style={styles.nonImageIconCircle}>
                      <Ionicons
                        name={isPdfDoc(previewDoc) ? 'document-text-outline' : 'document-outline'}
                        size={ms(34)}
                        color="#F87171"
                      />
                    </View>
                    <Text style={styles.nonImageTitle}>
                      {isPdfDoc(previewDoc) ? 'PDF Document Ready' : 'Document Ready'}
                    </Text>
                    <Text style={styles.nonImageDesc}>
                      Use Download or Open Externally below to view this document with your device viewer or save a copy.
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.previewActions}>
                <TouchableOpacity
                  style={styles.previewExternalBtn}
                  onPress={() => previewDoc.fileUrl && Linking.openURL(previewDoc.fileUrl).catch(() => showToast('Unable to open link.', 'error'))}
                  activeOpacity={0.8}
                >
                  <Ionicons name="open-outline" size={ms(16)} color="#D1D5DB" />
                  <Text style={styles.previewExternalText}>Open Externally</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.previewDownloadBtn}
                  onPress={() => handleDownloadDoc(previewDoc)}
                  disabled={downloadingKey === (previewDoc._id || previewDoc.fileUrl)}
                  activeOpacity={0.85}
                >
                  {downloadingKey === (previewDoc._id || previewDoc.fileUrl) ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={ms(16)} color="#FFFFFF" />
                      <Text style={styles.previewDownloadText}>Download</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        <ToastNotification
          visible={toast.visible}
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast((prev) => ({ ...prev, visible: false }))}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: wp(1.5) },
  headerTitle: { fontSize: wp(5.2), color: '#fff', fontWeight: '700', fontFamily: 'Inter_700Bold' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: wp(2.5) },
  readOnlyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(4),
    paddingHorizontal: s(9),
    paddingVertical: vs(4),
    borderRadius: ms(12),
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#262626',
  },
  readOnlyPillText: { fontSize: ms(10.5), color: '#9CA3AF', fontFamily: 'Inter_600SemiBold' },
  refreshBtn: {
    width: wp(9.5),
    height: wp(9.5),
    borderRadius: wp(4.75),
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: wp(4), paddingTop: hp(1) },

  skeletonCard: {
    height: hp(18),
    borderRadius: ms(18),
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#1F1F1F',
    marginBottom: vs(12),
  },

  summaryCard: {
    backgroundColor: '#141414',
    borderRadius: ms(18),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(4),
    marginBottom: vs(14),
    gap: vs(12),
  },
  summaryHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: s(12) },
  summaryIconWrap: {
    width: wp(10),
    height: wp(10),
    borderRadius: wp(5),
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: { fontSize: ms(15), color: '#fff', fontFamily: 'Inter_700Bold', marginBottom: vs(2) },
  summarySubtitle: { fontSize: ms(12), color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: ms(17) },

  checklistRow: { flexDirection: 'row', flexWrap: 'wrap', gap: s(6) },
  checklistChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(5),
    paddingHorizontal: s(9),
    paddingVertical: vs(4),
    borderRadius: ms(10),
    borderWidth: 1,
  },
  checklistChipOk: { backgroundColor: 'rgba(52, 211, 153, 0.1)', borderColor: 'rgba(52, 211, 153, 0.28)' },
  checklistChipMissing: { backgroundColor: '#1B1B1B', borderColor: '#2A2A2A' },
  checklistChipText: { fontSize: ms(10.5), color: '#9CA3AF', fontFamily: 'Inter_600SemiBold' },
  checklistChipTextOk: { color: '#34D399' },

  summaryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: s(8),
    paddingTop: vs(8),
    borderTopWidth: 1,
    borderTopColor: '#1F1F1F',
  },
  legalPill: { flexDirection: 'row', alignItems: 'center', gap: s(4) },
  legalPillText: { fontSize: ms(11), color: '#34D399', fontFamily: 'Inter_600SemiBold' },
  submittedText: { fontSize: ms(11), color: '#6B7280', fontFamily: 'Inter_400Regular' },

  emptyCard: {
    backgroundColor: '#141414',
    borderRadius: ms(18),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(6),
    alignItems: 'center',
    gap: vs(8),
  },
  emptyIconCircle: {
    width: wp(15),
    height: wp(15),
    borderRadius: wp(7.5),
    backgroundColor: '#1D1D1D',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: vs(4),
  },
  emptyTitle: { fontSize: ms(15), color: '#fff', fontFamily: 'Inter_700Bold', textAlign: 'center' },
  emptyDesc: { fontSize: ms(12), color: '#9CA3AF', fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: ms(18) },

  docsList: { gap: vs(12) },
  docCard: {
    backgroundColor: '#141414',
    borderRadius: ms(18),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(4),
    gap: vs(10),
  },
  docCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s(8) },
  docTypeBadge: { paddingHorizontal: s(10), paddingVertical: vs(3), borderRadius: ms(10), borderWidth: 1 },
  docTypeBadgeText: { fontSize: ms(11), fontFamily: 'Inter_700Bold' },
  docMetaRight: { fontSize: ms(10.5), color: '#6B7280', fontFamily: 'Inter_500Medium', flexShrink: 1, textAlign: 'right' },

  imageThumbWrap: {
    width: '100%',
    height: hp(18),
    borderRadius: ms(12),
    overflow: 'hidden',
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#262626',
  },
  imageThumb: { width: '100%', height: '100%' },

  filePreviewBox: {
    width: '100%',
    height: hp(10),
    borderRadius: ms(12),
    backgroundColor: 'rgba(167, 139, 250, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: vs(5),
    paddingHorizontal: wp(4),
  },
  filePreviewPdf: { backgroundColor: 'rgba(239, 68, 68, 0.08)', borderColor: 'rgba(239, 68, 68, 0.25)' },
  filePreviewLabel: { fontSize: ms(11.5), color: '#C4B5FD', fontFamily: 'Inter_600SemiBold', textAlign: 'center' },

  docInfoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s(8) },
  docFileName: { flex: 1, fontSize: ms(13), color: '#E5E7EB', fontFamily: 'Inter_600SemiBold' },
  docFileSize: { fontSize: ms(11), color: '#9CA3AF', fontFamily: 'Inter_500Medium' },

  actionsRow: { flexDirection: 'row', gap: s(10) },
  viewBtn: {
    flex: 1,
    height: vs(42),
    borderRadius: vs(21),
    backgroundColor: 'rgba(167, 139, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(6),
  },
  viewBtnText: { fontSize: ms(13), color: '#C4B5FD', fontFamily: 'Inter_600SemiBold' },
  downloadBtn: {
    flex: 1,
    height: vs(42),
    borderRadius: vs(21),
    backgroundColor: '#7C3AED',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(6),
  },
  downloadBtnText: { fontSize: ms(13), color: '#FFFFFF', fontFamily: 'Inter_700Bold' },

  modalOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    paddingHorizontal: wp(4),
    zIndex: 50,
  },
  previewModalCard: {
    width: '100%',
    maxHeight: hp(82),
    backgroundColor: '#141414',
    borderRadius: ms(20),
    borderWidth: 1,
    borderColor: '#262626',
    padding: wp(4.5),
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: vs(12),
  },
  previewLabel: { fontSize: ms(11), color: '#A78BFA', fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5 },
  previewFileName: { fontSize: ms(14), color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', marginTop: vs(2) },
  modalCloseBtn: {
    width: wp(8.5),
    height: wp(8.5),
    borderRadius: wp(4.25),
    backgroundColor: '#1F1F1F',
    borderWidth: 1,
    borderColor: '#2E2E2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBody: {
    width: '100%',
    height: hp(48),
    backgroundColor: '#0A0A0A',
    borderRadius: ms(14),
    borderWidth: 1,
    borderColor: '#222222',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: vs(14),
  },
  fullPreviewImage: { width: '100%', height: '100%' },
  nonImagePreview: { paddingHorizontal: wp(6), alignItems: 'center', gap: vs(8) },
  nonImageIconCircle: {
    width: wp(16),
    height: wp(16),
    borderRadius: wp(8),
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: vs(4),
  },
  nonImageTitle: { fontSize: ms(15), color: '#FFFFFF', fontFamily: 'Inter_700Bold' },
  nonImageDesc: { fontSize: ms(12), color: '#9CA3AF', fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: ms(18) },
  previewActions: { flexDirection: 'row', gap: s(10) },
  previewExternalBtn: {
    flex: 1,
    height: vs(44),
    borderRadius: vs(22),
    backgroundColor: '#1D1D1D',
    borderWidth: 1,
    borderColor: '#2F2F2F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(6),
  },
  previewExternalText: { fontSize: ms(13), color: '#E5E7EB', fontFamily: 'Inter_600SemiBold' },
  previewDownloadBtn: {
    flex: 1,
    height: vs(44),
    borderRadius: vs(22),
    backgroundColor: '#7C3AED',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(6),
  },
  previewDownloadText: { fontSize: ms(13), color: '#FFFFFF', fontFamily: 'Inter_700Bold' },
});

