import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ActivityIndicator, StatusBar, Modal, Alert } from 'react-native';
import { Stack, useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Calendar, ChevronDown, ChevronUp, Scale, Camera, Edit3, Trash2 } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing } from '@/constants/theme';
import api from '@/services/api';
import { showToast } from '@/services/toast';
import { formatDisplayDate, getSafeTimestamp } from '@/services/dateUtils';
import { useUser } from '@/context/UserContext';
import { ZoomableImageModal, ZoomablePhoto } from '@/components/ZoomableImageModal';

export default function ClientEvaluations() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { clients, currentUser } = useUser();
    const { colors, mode } = useTheme();
    const styles = useMemo(() => getStyles(colors, mode), [mode, colors]);
    const client = clients.find(c => String(c.id) === String(id));

    const [evaluations, setEvaluations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedId, setExpandedId] = useState<number | string | null>(null);

    // Image Modal State
    const [zoomPhotos, setZoomPhotos] = useState<ZoomablePhoto[]>([]);
    const [zoomInitialIndex, setZoomInitialIndex] = useState(0);
    const [zoomModalVisible, setZoomModalVisible] = useState(false);
    const [deletingId, setDeletingId] = useState<number | string | null>(null);

    // Compare State
    const [compareBase, setCompareBase] = useState<any>(null);
    const [compareTarget, setCompareTarget] = useState<any>(null);
    const [isSelectingTarget, setIsSelectingTarget] = useState(false);

    const userRole = String(currentUser?.role || '');
    const canEdit = userRole === 'coach' || userRole === 'independiente' || userRole === 'admin';

    const openEvaluationPhotoZoom = (ev: any, targetUrl: string) => {
        const list: ZoomablePhoto[] = [
            { label: 'Frente', url: ev.front_photo_url },
            { label: 'Lateral', url: ev.side_photo_url },
            { label: 'Espalda', url: ev.back_photo_url },
        ].filter((p) => !!p.url);
        const idx = Math.max(0, list.findIndex(p => p.url === targetUrl));
        if (list.length === 0) return;
        setZoomPhotos(list);
        setZoomInitialIndex(idx);
        setZoomModalVisible(true);
    };

    const handleDeleteEvaluation = (ev: any) => {
        if (!ev.id || ev.id === 'initial_bio') {
            Alert.alert('No permitido', 'El registro inicial del perfil no se puede eliminar.');
            return;
        }

        Alert.alert(
            'Eliminar Evaluación',
            '¿Estás seguro de que deseas eliminar esta evaluación? Se borrarán también las fotos asociadas.',
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Eliminar',
                    style: 'destructive',
                    onPress: async () => {
                        setDeletingId(ev.id);
                        try {
                            await api.delete(`clients/${id}/progress/${ev.id}`);
                            setEvaluations(prev => prev.filter(item => String(item.id) !== String(ev.id)));
                            if (expandedId === ev.id) setExpandedId(null);
                            showToast.success('Evaluación eliminada correctamente');
                        } catch (error: any) {
                            console.error('Error deleting evaluation:', error?.response?.data || error?.message);
                            showToast.error(error?.response?.data?.message || 'No se pudo eliminar la evaluación');
                        } finally {
                            setDeletingId(null);
                        }
                    }
                }
            ]
        );
    };

    useFocusEffect(
        useCallback(() => {
            if (id) {
                loadEvaluations();
            }
        }, [id])
    );

    const handleEditEvaluation = (ev: any) => {
        if (ev.id === 'initial_bio') {
            Alert.alert(
                'Datos Iniciales del Cliente',
                'Esta evaluación corresponde a los datos iniciales registrados en el perfil del cliente. ¿Deseas editarlos desde su perfil?',
                [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                        text: 'Editar Perfil',
                        onPress: () => router.push({ pathname: '/client/edit/[id]', params: { id: String(id) } })
                    }
                ]
            );
            return;
        }

        router.push({
            pathname: '/client/progress/edit',
            params: { item: JSON.stringify(ev), clientId: String(id) }
        });
    };

    const loadEvaluations = async () => {
        setLoading(true);
        try {
            const response = await api.get(`clients/${id}/progress`);
            let evals = Array.isArray(response.data) ? response.data : response.data.data || [];
            const formatUrl = (path: string | null | undefined) => {
                if (!path) return null;
                if (!path.startsWith('http')) {
                    return `https://aftraining-storage.sfo2.digitaloceanspaces.com/${path}`;
                }
                if (path.includes('aftraining.skecomponent.mx/storage')) {
                    return path.replace('https://aftraining.skecomponent.mx', 'http://192.168.3.198:8000');
                }
                return path;
            };

            if (client) {
                const initialDate = client?.created_at || (client as any)?.created_at;
                evals.unshift({
                    id: 'initial_bio',
                    weight: (client as any).starting_weight || client.weight,
                    measurements: typeof client.initial_measurements === 'string' 
                        ? JSON.parse(client.initial_measurements) 
                        : (client.initial_measurements || {}),
                    recorded_at: initialDate,
                    created_at: initialDate,
                    comments: 'Datos iniciales del cliente al registrarse en el sistema.',
                    front_photo_url: formatUrl(client.front_photo_url),
                    side_photo_url: formatUrl(client.side_photo_url),
                    back_photo_url: formatUrl(client.back_photo_url)
                });
            }

            evals = evals.map((ev: any) => ({
                ...ev,
                front_photo_url: formatUrl(ev.front_photo_url),
                side_photo_url: formatUrl(ev.side_photo_url),
                back_photo_url: formatUrl(ev.back_photo_url)
            }));

            evals.sort((a: any, b: any) => {
                const dateA = getSafeTimestamp(a.recorded_at || a.created_at);
                const dateB = getSafeTimestamp(b.recorded_at || b.created_at);
                return dateB - dateA;
            });
            setEvaluations(evals);
        } catch (error) {
            console.error('Error fetching evaluations:', error);
        } finally {
            setLoading(false);
        }
    };

    const toggleExpand = (evalId: number | string) => {
        setExpandedId(prev => prev === evalId ? null : evalId);
    };

    const startComparison = (ev: any) => {
        setCompareBase(ev);
        setIsSelectingTarget(true);
    };

    const formatDate = (dateStr: string, isInitial = false) => {
        return formatDisplayDate(dateStr, isInitial ? 'Registro Inicial' : 'Sin fecha');
    };

    return (
        <View style={styles.container}>
            <Stack.Screen options={{ headerShown: false }} />
            <StatusBar barStyle="light-content" />

            <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Todas las Evaluaciones</Text>
                {(currentUser?.role === 'coach' || currentUser?.role === 'independiente' || String(currentUser?.id) === String(id)) && (
                    <TouchableOpacity 
                        style={{ marginLeft: 'auto', backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }}
                        onPress={() => router.push({ pathname: '/client/progress/[id]', params: { id: String(id) } })}
                    >
                        <Text style={{ color: '#000', fontWeight: '800', fontSize: 12 }}>+ Registrar</Text>
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                {loading ? (
                    <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
                ) : evaluations.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Calendar size={48} color={Colors.textMuted} />
                        <Text style={styles.emptyText}>Aún no hay evaluaciones registradas para este cliente.</Text>
                    </View>
                ) : (
                    evaluations.map((ev, index) => {
                        const isExpanded = expandedId === ev.id;
                        const date = formatDate(ev.recorded_at || ev.created_at, ev.id === 'initial_bio');
                        const hasPhotos = ev.front_photo_url || ev.side_photo_url || ev.back_photo_url;
                        
                        return (
                            <View key={ev.id || index} style={[styles.card, isExpanded && styles.cardExpanded]}>
                                <TouchableOpacity 
                                    style={styles.cardHeader} 
                                    onPress={() => toggleExpand(ev.id)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.cardHeaderLeft}>
                                        <View style={styles.dateBadge}>
                                            <Calendar size={16} color={Colors.primary} />
                                            <Text style={styles.dateText}>{date}</Text>
                                        </View>
                                        {ev.weight && (
                                            <Text style={styles.weightSummary}>Peso: {ev.weight} kg</Text>
                                        )}
                                    </View>
                                    
                                    <View style={styles.cardHeaderRight}>
                                        {hasPhotos && <Camera size={16} color={colors.textMuted} style={{ marginRight: 8 }} />}
                                        {canEdit && (
                                            <TouchableOpacity 
                                                style={styles.cardHeaderEditBtn}
                                                onPress={(e) => {
                                                    e.stopPropagation?.();
                                                    handleEditEvaluation(ev);
                                                }}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                activeOpacity={0.7}
                                            >
                                                <Edit3 size={15} color={colors.primary} />
                                            </TouchableOpacity>
                                        )}
                                        {canEdit && ev.id !== 'initial_bio' && (
                                            <TouchableOpacity 
                                                style={[styles.cardHeaderEditBtn, { backgroundColor: 'rgba(239, 68, 68, 0.14)', borderColor: 'rgba(239, 68, 68, 0.3)' }]}
                                                onPress={(e) => {
                                                    e.stopPropagation?.();
                                                    handleDeleteEvaluation(ev);
                                                }}
                                                disabled={deletingId === ev.id}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                activeOpacity={0.7}
                                            >
                                                {deletingId === ev.id ? (
                                                    <ActivityIndicator size="small" color="#ef4444" />
                                                ) : (
                                                    <Trash2 size={15} color="#ef4444" />
                                                )}
                                            </TouchableOpacity>
                                        )}
                                        {isExpanded ? <ChevronUp size={20} color={colors.textMuted} /> : <ChevronDown size={20} color={colors.textMuted} />}
                                    </View>
                                </TouchableOpacity>

                                {isExpanded && (
                                    <View style={styles.cardBody}>
                                        <View style={styles.divider} />
                                        
                                        {/* Mediciones (Measurements) */}
                                        {ev.measurements && Object.keys(ev.measurements).length > 0 && (
                                            <View style={styles.measurementsSection}>
                                                <Text style={styles.sectionSubtitle}>Medidas Corporales</Text>
                                                <View style={styles.measurementsGrid}>
                                                    {Object.entries(ev.measurements).map(([k, v]) => (
                                                        <View key={k} style={styles.measurementItem}>
                                                            <Text style={styles.measurementKey}>{k}</Text>
                                                            <Text style={styles.measurementValue}>{v as string}</Text>
                                                        </View>
                                                    ))}
                                                </View>
                                            </View>
                                        )}

                                        {/* Comentarios */}
                                        {ev.comments && (
                                            <View style={styles.commentsSection}>
                                                <Text style={styles.sectionSubtitle}>Comentarios / Notas</Text>
                                                <View style={styles.commentBox}>
                                                    <Text style={styles.commentText}>{ev.comments}</Text>
                                                </View>
                                            </View>
                                        )}

                                        {/* Fotos de Progreso */}
                                        {hasPhotos && (
                                            <View style={styles.photosSection}>
                                                <Text style={styles.sectionSubtitle}>Fotos de Progreso</Text>
                                                <View style={styles.photoGrid}>
                                                    {[
                                                        { label: 'Frente', url: ev.front_photo_url },
                                                        { label: 'Lateral', url: ev.side_photo_url },
                                                        { label: 'Espalda', url: ev.back_photo_url }
                                                    ].map((photo, i) => photo.url ? (
                                                        <TouchableOpacity 
                                                            key={i} 
                                                            style={styles.photoWrapper}
                                                            onPress={() => openEvaluationPhotoZoom(ev, photo.url)}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Image source={{ uri: photo.url }} style={styles.photoImage} />
                                                            <View style={[styles.photoLabelOverlay, { paddingBottom: Math.max(4, insets.bottom) }]}>
                                                                <Text style={styles.photoLabelText}>{photo.label}</Text>
                                                            </View>
                                                        </TouchableOpacity>
                                                    ) : null)}
                                                </View>
                                                
                                                <TouchableOpacity 
                                                    style={styles.compareBtn}
                                                    onPress={() => startComparison(ev)}
                                                >
                                                    <Text style={styles.compareBtnText}>Comparar con otra fecha</Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {/* Action Buttons */}
                                        <View style={styles.cardActionsRow}>
                                            {canEdit && (
                                                <TouchableOpacity 
                                                    style={styles.cardActionEditBtn}
                                                    onPress={() => handleEditEvaluation(ev)}
                                                    activeOpacity={0.8}
                                                >
                                                    <Edit3 size={15} color="#000" />
                                                    <Text style={styles.cardActionEditText}>Editar Evaluación</Text>
                                                </TouchableOpacity>
                                            )}
                                            {ev.id !== 'initial_bio' && (
                                                <TouchableOpacity 
                                                    style={styles.cardActionDetailBtn}
                                                    onPress={() => router.push({
                                                        pathname: '/client/progress/detail',
                                                        params: { item: JSON.stringify(ev), clientId: String(id) }
                                                    })}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text style={styles.cardActionDetailText}>Ver Detalle</Text>
                                                </TouchableOpacity>
                                            )}
                                            {canEdit && ev.id !== 'initial_bio' && (
                                                <TouchableOpacity 
                                                    style={[styles.cardActionDetailBtn, { backgroundColor: 'rgba(239, 68, 68, 0.14)', borderColor: 'rgba(239, 68, 68, 0.35)', flexDirection: 'row', gap: 6 }]}
                                                    onPress={() => handleDeleteEvaluation(ev)}
                                                    disabled={deletingId === ev.id}
                                                    activeOpacity={0.8}
                                                >
                                                    {deletingId === ev.id ? (
                                                        <ActivityIndicator size="small" color="#ef4444" />
                                                    ) : (
                                                        <>
                                                            <Trash2 size={14} color="#ef4444" />
                                                            <Text style={[styles.cardActionDetailText, { color: '#ef4444' }]}>Eliminar</Text>
                                                        </>
                                                    )}
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </View>
                                )}
                            </View>
                        );
                    })
                )}
                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Modal con zoom para ver fotos en grande */}
            <ZoomableImageModal
                visible={zoomModalVisible}
                photos={zoomPhotos}
                initialIndex={zoomInitialIndex}
                onClose={() => setZoomModalVisible(false)}
            />

            {/* Modal Seleccionador de Fecha a Comparar */}
            <Modal visible={isSelectingTarget} animationType="slide" transparent={true}>
                <View style={styles.selectModalOverlay}>
                    <View style={styles.selectModalContent}>
                        <View style={styles.selectModalHeader}>
                            <Text style={styles.selectModalTitle}>Elige fecha para comparar</Text>
                            <TouchableOpacity onPress={() => setIsSelectingTarget(false)} style={styles.selectModalClose}>
                                <Text style={styles.selectModalCloseText}>Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={{ maxHeight: 400 }}>
                            {evaluations.filter(e => e.id !== compareBase?.id).map(e => (
                                <TouchableOpacity 
                                    key={e.id} 
                                    style={styles.selectEvalItem}
                                    onPress={() => {
                                        setCompareTarget(e);
                                        setIsSelectingTarget(false);
                                    }}
                                >
                                    <Calendar size={18} color={Colors.textMuted} />
                                    <Text style={styles.selectEvalText}>{formatDate(e.recorded_at || e.created_at, e.id === 'initial_bio')}</Text>
                                    <View style={{ flex: 1 }} />
                                    {e.weight && <Text style={styles.selectEvalSubtext}>{e.weight} kg</Text>}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Modal de Visor Lado a Lado */}
            <Modal visible={!!compareBase && !!compareTarget} animationType="slide">
                <View style={[styles.compareViewerContainer, { paddingTop: insets.top }]}>
                    <View style={styles.compareViewerHeader}>
                        <TouchableOpacity 
                            onPress={() => {
                                setCompareTarget(null);
                                setCompareBase(null);
                            }}
                            style={styles.compareViewerCloseBtn}
                        >
                            <ArrowLeft size={24} color={Colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.compareViewerTitle}>Comparación</Text>
                        <View style={{ width: 24 }} />
                    </View>

                    <View style={styles.compareLabelsRow}>
                        <View style={styles.compareLabelCol}>
                            <Text style={styles.compareDateText}>{compareBase ? formatDate(compareBase.recorded_at || compareBase.created_at, compareBase.id === 'initial_bio') : ''}</Text>
                        </View>
                        <View style={styles.compareLabelCol}>
                            <Text style={styles.compareDateText}>{compareTarget ? formatDate(compareTarget.recorded_at || compareTarget.created_at, compareTarget.id === 'initial_bio') : ''}</Text>
                        </View>
                    </View>

                    <ScrollView 
                        style={{ flex: 1 }}
                        maximumZoomScale={4}
                        minimumZoomScale={1}
                        bouncesZoom={true}
                        showsVerticalScrollIndicator={false}
                    >
                        {/* FRENTE */}
                        <Text style={styles.compareCategoryTitle}>Frente</Text>
                        <View style={styles.compareImagesRow}>
                            <View style={styles.compareImageContainer}>
                                {compareBase?.front_photo_url ? (
                                    <Image source={{ uri: compareBase.front_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                            <View style={styles.compareImageContainer}>
                                {compareTarget?.front_photo_url ? (
                                    <Image source={{ uri: compareTarget.front_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                        </View>

                        {/* LATERAL */}
                        <Text style={styles.compareCategoryTitle}>Lateral</Text>
                        <View style={styles.compareImagesRow}>
                            <View style={styles.compareImageContainer}>
                                {compareBase?.side_photo_url ? (
                                    <Image source={{ uri: compareBase.side_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                            <View style={styles.compareImageContainer}>
                                {compareTarget?.side_photo_url ? (
                                    <Image source={{ uri: compareTarget.side_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                        </View>

                        {/* ESPALDA */}
                        <Text style={styles.compareCategoryTitle}>Espalda</Text>
                        <View style={styles.compareImagesRow}>
                            <View style={styles.compareImageContainer}>
                                {compareBase?.back_photo_url ? (
                                    <Image source={{ uri: compareBase.back_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                            <View style={styles.compareImageContainer}>
                                {compareTarget?.back_photo_url ? (
                                    <Image source={{ uri: compareTarget.back_photo_url }} style={styles.compareImage} resizeMode="cover" />
                                ) : (
                                    <View style={styles.noPhotoBox}><Text style={styles.noPhotoText}>Sin Foto</Text></View>
                                )}
                            </View>
                        </View>
                        
                        <View style={{ height: 60 }} />
                    </ScrollView>
                </View>
            </Modal>
        </View>
    );
}

const getStyles = (colors: any, mode: 'dark' | 'light') => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        backgroundColor: colors.surface,
        paddingTop: 60,
        paddingBottom: 20,
        paddingHorizontal: Spacing.lg,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
    },
    backBtn: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: colors.text,
    },
    content: {
        flex: 1,
        padding: Spacing.md,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 60,
        padding: 40,
    },
    emptyText: {
        color: colors.textMuted,
        textAlign: 'center',
        marginTop: 16,
        fontSize: 16,
        fontWeight: '500',
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    cardExpanded: {
        borderColor: colors.primary + '50',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
    },
    cardHeaderLeft: {
        flex: 1,
    },
    cardHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    cardHeaderEditBtn: {
        padding: 6,
        borderRadius: 8,
        backgroundColor: mode === 'dark' ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.1)',
        marginRight: 8,
    },
    cardActionsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 16,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    cardActionEditBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        paddingVertical: 10,
        borderRadius: 12,
        gap: 6,
    },
    cardActionEditText: {
        color: '#000',
        fontWeight: '800',
        fontSize: 13,
    },
    cardActionDetailBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: mode === 'dark' ? '#27272a' : '#f1f5f9',
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardActionDetailText: {
        color: colors.text,
        fontWeight: '700',
        fontSize: 13,
    },
    dateBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: mode === 'dark' ? 'rgba(93, 166, 255, 0.15)' : 'rgba(29, 78, 216, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        alignSelf: 'flex-start',
        marginBottom: 8,
    },
    dateText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },
    weightSummary: {
        fontSize: 18,
        fontWeight: '900',
        color: colors.text,
    },
    cardBody: {
        padding: 16,
        paddingTop: 0,
    },
    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginBottom: 16,
    },
    sectionSubtitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 10,
    },
    measurementsSection: {
        marginBottom: 20,
    },
    measurementsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    measurementItem: {
        backgroundColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : colors.surface_lowest,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    measurementKey: {
        fontSize: 12,
        color: colors.textMuted,
        fontWeight: '600',
        textTransform: 'capitalize',
    },
    measurementValue: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '800',
    },
    commentsSection: {
        marginBottom: 20,
    },
    commentBox: {
        backgroundColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : colors.surface_lowest,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        borderRadius: 12,
    },
    commentText: {
        color: colors.text,
        fontSize: 14,
        fontStyle: 'italic',
        lineHeight: 20,
    },
    photosSection: {
        marginBottom: 8,
    },
    photoGrid: {
        flexDirection: 'row',
        gap: 10,
    },
    photoWrapper: {
        flex: 1,
        aspectRatio: 3 / 4,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border,
        position: 'relative',
    },
    photoImage: {
        width: '100%',
        height: '100%',
    },
    photoLabelOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingVertical: 4,
        alignItems: 'center',
    },
    photoLabelText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.9)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCloseArea: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
    },
    modalContent: {
        width: '100%',
        height: '80%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCloseBtn: {
        position: 'absolute',
        top: 20,
        right: 20,
        zIndex: 10,
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    modalCloseText: {
        color: '#fff',
        fontWeight: '700',
    },
    fullScreenImage: {
        width: '90%',
        height: '100%',
    },
    // Nuevos estilos para Comparación
    compareBtn: {
        marginTop: 16,
        padding: 12,
        backgroundColor: colors.primary + '15',
        borderRadius: 8,
        alignItems: 'center',
    },
    compareBtnText: {
        color: colors.primary,
        fontWeight: 'bold',
        fontSize: 14,
    },
    selectModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    selectModalContent: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: Spacing.md,
        paddingBottom: 40,
    },
    selectModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    selectModalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.text,
    },
    selectModalClose: {
        padding: 8,
    },
    selectModalCloseText: {
        color: colors.primary,
        fontWeight: '600',
    },
    selectEvalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: mode === 'dark' ? colors.background : colors.surface_lowest,
        borderRadius: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    selectEvalText: {
        marginLeft: 12,
        fontSize: 16,
        color: colors.text,
        fontWeight: '500',
    },
    selectEvalSubtext: {
        fontSize: 14,
        color: colors.textMuted,
    },
    compareViewerContainer: {
        flex: 1,
        backgroundColor: colors.background,
    },
    compareViewerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: Spacing.md,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    compareViewerCloseBtn: {
        padding: 8,
    },
    compareViewerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.text,
    },
    compareLabelsRow: {
        flexDirection: 'row',
        backgroundColor: mode === 'dark' ? colors.surfaceLight : colors.surface_lowest,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    compareLabelCol: {
        flex: 1,
        alignItems: 'center',
    },
    compareDateText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: colors.text,
    },
    compareCategoryTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.primary,
        textAlign: 'center',
        marginTop: 20,
        marginBottom: 8,
    },
    compareImagesRow: {
        flexDirection: 'row',
        paddingHorizontal: 8,
    },
    compareImageContainer: {
        flex: 1,
        height: 250,
        marginHorizontal: 4,
        backgroundColor: colors.surface,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border,
    },
    compareImage: {
        width: '100%',
        height: '100%',
    },
    noPhotoBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: mode === 'dark' ? colors.surfaceLight : colors.surface_lowest,
    },
    noPhotoText: {
        color: colors.textMuted,
        fontSize: 14,
    }
});
