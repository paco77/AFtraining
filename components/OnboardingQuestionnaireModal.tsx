import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronLeft, ChevronRight, ClipboardList, Send, X } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';
import api from '@/services/api';
import { showToast } from '@/services/toast';

export interface QuestionnaireQuestionItem {
    id: number;
    question_text: string;
    question_type: 'open' | 'checkbox' | string;
    options?: string[] | null;
    is_required: boolean;
    sort_order?: number;
}

export interface OnboardingQuestionnaireItem {
    id: number;
    coach_id: number;
    title: string;
    description?: string | null;
    type: string;
    type_label?: string;
    is_active: boolean;
    already_submitted: boolean;
    submissions_count?: number;
    last_submitted_at?: string | null;
    questions: QuestionnaireQuestionItem[];
}

interface OnboardingQuestionnaireModalProps {
    visible: boolean;
    questionnaire: OnboardingQuestionnaireItem | null;
    clientProgressLogId?: number | null;
    onClose: () => void;
    onSubmitted: (questionnaireId: number, progressLogId?: number | null) => void;
}

export function OnboardingQuestionnaireModal({
    visible,
    questionnaire,
    clientProgressLogId = null,
    onClose,
    onSubmitted,
}: OnboardingQuestionnaireModalProps) {
    const insets = useSafeAreaInsets();
    const { colors, mode } = useTheme();
    const [textAnswers, setTextAnswers] = useState<Record<number, string>>({});
    const [checkboxAnswers, setCheckboxAnswers] = useState<Record<number, string[]>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [sliderWidth, setSliderWidth] = useState(Dimensions.get('window').width);
    const sliderRef = useRef<any>(null);

    useEffect(() => {
        if (visible && questionnaire) {
            setTextAnswers({});
            setCheckboxAnswers({});
            setCurrentSlide(0);
            setTimeout(() => {
                sliderRef.current?.scrollTo({ x: 0, animated: false });
            }, 0);
        }
    }, [visible, questionnaire?.id]);

    if (!questionnaire) return null;

    const questions = questionnaire.questions || [];
    const totalQuestions = questions.length;
    const isLastSlide = totalQuestions > 0 && currentSlide === totalQuestions - 1;
    const progressPercent = totalQuestions > 0 ? ((currentSlide + 1) / totalQuestions) * 100 : 0;

    const isQuestionAnswered = (q: QuestionnaireQuestionItem): boolean => {
        if (q.question_type === 'checkbox') {
            return (checkboxAnswers[q.id] || []).length > 0;
        }
        return (textAnswers[q.id] || '').trim().length > 0;
    };

    const goToSlide = (targetIdx: number) => {
        if (targetIdx < 0 || targetIdx >= totalQuestions) return;
        Keyboard.dismiss();
        setCurrentSlide(targetIdx);
        sliderRef.current?.scrollTo({ x: targetIdx * sliderWidth, animated: true });
    };

    const handleNext = () => {
        const currentQ = questions[currentSlide];
        if (currentQ?.is_required && !isQuestionAnswered(currentQ)) {
            showToast.error(
                currentQ.question_type === 'checkbox'
                    ? 'Selecciona al menos una opción para continuar'
                    : 'Responde esta pregunta obligatoria para continuar'
            );
            return;
        }
        goToSlide(currentSlide + 1);
    };

    const toggleOption = (questionId: number, option: string) => {
        setCheckboxAnswers((prev) => {
            const current = prev[questionId] || [];
            const exists = current.includes(option);
            return {
                ...prev,
                [questionId]: exists
                    ? current.filter((o) => o !== option)
                    : [...current, option],
            };
        });
    };

    const handleSubmit = async () => {
        if (isSubmitting) return;

        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            if (!q.is_required) continue;
            if (!isQuestionAnswered(q)) {
                goToSlide(i);
                showToast.error(
                    q.question_type === 'checkbox'
                        ? `Selecciona al menos una opción en la pregunta ${i + 1}`
                        : `Completa la pregunta obligatoria ${i + 1}`
                );
                return;
            }
        }

        const answersPayload = questions.map((q) => {
            if (q.question_type === 'checkbox') {
                return {
                    question_id: q.id,
                    selected_options: checkboxAnswers[q.id] || [],
                };
            }
            return {
                question_id: q.id,
                answer_text: (textAnswers[q.id] || '').trim(),
            };
        });

        setIsSubmitting(true);
        try {
            const payload: Record<string, any> = {
                answers: answersPayload,
            };
            if (clientProgressLogId) {
                payload.client_progress_log_id = clientProgressLogId;
            }
            await api.post(`questionnaires/${questionnaire.id}/responses`, payload);
            showToast.success('Cuestionario enviado correctamente');
            onSubmitted(questionnaire.id, clientProgressLogId);
            onClose();
        } catch (error: any) {
            const msg = error?.response?.data?.message || 'No se pudo enviar el cuestionario';
            showToast.error(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                style={[styles.container, { backgroundColor: colors.background }]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {/* Header */}
                <View
                    style={[
                        styles.header,
                        {
                            paddingTop: Math.max(insets.top, 16) + 4,
                            backgroundColor: colors.surface,
                            borderBottomColor: colors.border,
                        },
                    ]}
                >
                    <View style={styles.headerLeft}>
                        <View style={styles.headerIconCircle}>
                            <ClipboardList size={18} color="#F59E0B" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                                {questionnaire.title}
                            </Text>
                            <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
                                {totalQuestions > 0
                                    ? `Pregunta ${currentSlide + 1} de ${totalQuestions}`
                                    : (questionnaire.type === 'review' ? 'Cuestionario de Seguimiento' : 'Cuestionario de Cliente Nuevo')}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        style={[styles.closeBtn, { backgroundColor: colors.background }]}
                        onPress={onClose}
                        disabled={isSubmitting}
                    >
                        <X size={20} color={colors.text} />
                    </TouchableOpacity>
                </View>

                {/* Progress Bar */}
                {totalQuestions > 0 && (
                    <View style={[styles.progressBarWrap, { backgroundColor: colors.surface }]}>
                        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                            <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
                        </View>
                    </View>
                )}

                {/* Description Banner (solo en la primera pregunta) */}
                {questionnaire.description && currentSlide === 0 ? (
                    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                        <View
                            style={[
                                styles.descriptionBox,
                                {
                                    backgroundColor: mode === 'dark' ? 'rgba(245, 158, 11, 0.10)' : 'rgba(245, 158, 11, 0.08)',
                                    borderColor: 'rgba(245, 158, 11, 0.30)',
                                },
                            ]}
                        >
                            <Text style={[styles.descriptionText, { color: colors.text }]}>
                                {questionnaire.description}
                            </Text>
                        </View>
                    </View>
                ) : null}

                {/* Horizontal Question Slider */}
                <View
                    style={{ flex: 1 }}
                    onLayout={(e) => {
                        const w = e.nativeEvent.layout.width;
                        if (w > 0 && Math.abs(w - sliderWidth) > 1) {
                            setSliderWidth(w);
                        }
                    }}
                >
                    <ScrollView
                        ref={sliderRef}
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        scrollEventThrottle={16}
                        onMomentumScrollEnd={(e) => {
                            const w = e.nativeEvent.layoutMeasurement.width || sliderWidth;
                            const idx = Math.round(e.nativeEvent.contentOffset.x / w);
                            if (idx >= 0 && idx < totalQuestions && idx !== currentSlide) {
                                Keyboard.dismiss();
                                setCurrentSlide(idx);
                            }
                        }}
                    >
                        {questions.map((q, idx) => {
                            const selectedOptions = checkboxAnswers[q.id] || [];
                            return (
                                <ScrollView
                                    key={q.id}
                                    style={{ width: sliderWidth }}
                                    contentContainerStyle={styles.slideScrollContent}
                                    keyboardShouldPersistTaps="handled"
                                    showsVerticalScrollIndicator={false}
                                >
                                    <View
                                        style={[
                                            styles.questionCard,
                                            {
                                                backgroundColor: colors.surface,
                                                borderColor: colors.border,
                                            },
                                        ]}
                                    >
                                        <View style={styles.questionBadgeRow}>
                                            <View style={styles.questionNumBadge}>
                                                <Text style={styles.questionNumBadgeText}>
                                                    PREGUNTA {idx + 1} / {totalQuestions}
                                                </Text>
                                            </View>
                                            {q.is_required ? (
                                                <Text style={styles.requiredTag}>Obligatoria *</Text>
                                            ) : (
                                                <Text style={[styles.optionalTag, { color: colors.textMuted }]}>Opcional</Text>
                                            )}
                                        </View>

                                        <Text style={[styles.questionTitle, { color: colors.text }]}>
                                            {q.question_text}
                                        </Text>

                                        {q.question_type === 'checkbox' && Array.isArray(q.options) ? (
                                            <View style={styles.optionsList}>
                                                {q.options.map((opt) => {
                                                    const isSelected = selectedOptions.includes(opt);
                                                    return (
                                                        <TouchableOpacity
                                                            key={opt}
                                                            style={[
                                                                styles.optionRow,
                                                                {
                                                                    backgroundColor: isSelected
                                                                        ? 'rgba(16, 185, 129, 0.12)'
                                                                        : colors.background,
                                                                    borderColor: isSelected ? '#10B981' : colors.border,
                                                                },
                                                            ]}
                                                            onPress={() => toggleOption(q.id, opt)}
                                                            activeOpacity={0.75}
                                                        >
                                                            <View
                                                                style={[
                                                                    styles.checkboxBox,
                                                                    {
                                                                        borderColor: isSelected ? '#10B981' : colors.textMuted,
                                                                        backgroundColor: isSelected ? '#10B981' : 'transparent',
                                                                    },
                                                                ]}
                                                            >
                                                                {isSelected && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
                                                            </View>
                                                            <Text
                                                                style={[
                                                                    styles.optionText,
                                                                    { color: isSelected ? '#10B981' : colors.text },
                                                                ]}
                                                            >
                                                                {opt}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>
                                        ) : (
                                            <TextInput
                                                style={[
                                                    styles.textInput,
                                                    {
                                                        backgroundColor: colors.background,
                                                        borderColor: colors.border,
                                                        color: colors.text,
                                                    },
                                                ]}
                                                value={textAnswers[q.id] || ''}
                                                onChangeText={(val) =>
                                                    setTextAnswers((prev) => ({ ...prev, [q.id]: val }))
                                                }
                                                placeholder="Escribe tu respuesta aquí..."
                                                placeholderTextColor={colors.textMuted}
                                                multiline
                                                textAlignVertical="top"
                                            />
                                        )}
                                    </View>
                                </ScrollView>
                            );
                        })}
                    </ScrollView>
                </View>

                {/* Footer Controls: Dots + Anterior / Siguiente / Enviar */}
                <View
                    style={[
                        styles.footer,
                        {
                            backgroundColor: colors.surface,
                            borderTopColor: colors.border,
                            paddingBottom: Math.max(insets.bottom, 14) + 6,
                        },
                    ]}
                >
                    {totalQuestions > 1 && totalQuestions <= 15 && (
                        <View style={styles.dotsRow}>
                            {questions.map((q, idx) => {
                                const answered = isQuestionAnswered(q);
                                const active = idx === currentSlide;
                                return (
                                    <TouchableOpacity
                                        key={q.id}
                                        onPress={() => goToSlide(idx)}
                                        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                                    >
                                        <View
                                            style={[
                                                styles.dot,
                                                { backgroundColor: colors.border },
                                                answered && { backgroundColor: '#10B981' },
                                                active && styles.dotActive,
                                            ]}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    <View style={styles.navButtonsRow}>
                        <TouchableOpacity
                            style={[
                                styles.prevBtn,
                                { borderColor: colors.border, backgroundColor: colors.background },
                                currentSlide === 0 && { opacity: 0.4 },
                            ]}
                            onPress={() => goToSlide(currentSlide - 1)}
                            disabled={currentSlide === 0 || isSubmitting}
                            activeOpacity={0.8}
                        >
                            <ChevronLeft size={18} color={colors.text} />
                            <Text style={[styles.prevBtnText, { color: colors.text }]}>Anterior</Text>
                        </TouchableOpacity>

                        {isLastSlide ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, isSubmitting && { opacity: 0.7 }]}
                                onPress={handleSubmit}
                                disabled={isSubmitting}
                                activeOpacity={0.85}
                            >
                                {isSubmitting ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <>
                                        <Send size={16} color="#000000" />
                                        <Text style={styles.primaryBtnText}>Enviar</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        ) : (
                            <TouchableOpacity
                                style={styles.primaryBtn}
                                onPress={handleNext}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.primaryBtnText}>Siguiente</Text>
                                <ChevronRight size={18} color="#000000" />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 12,
        borderBottomWidth: 1,
        gap: 10,
    },
    headerLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    headerIconCircle: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '800',
    },
    headerSubtitle: {
        fontSize: 12,
        marginTop: 1,
        fontWeight: '600',
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    progressBarWrap: {
        paddingHorizontal: 16,
        paddingBottom: 10,
    },
    progressTrack: {
        height: 5,
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        backgroundColor: '#F59E0B',
        borderRadius: 3,
    },
    descriptionBox: {
        borderRadius: 12,
        borderWidth: 1,
        padding: 10,
    },
    descriptionText: {
        fontSize: 12,
        lineHeight: 18,
    },
    slideScrollContent: {
        padding: 16,
        paddingTop: 14,
        paddingBottom: 28,
    },
    questionCard: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 16,
        gap: 12,
    },
    questionBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    questionNumBadge: {
        backgroundColor: 'rgba(245, 158, 11, 0.16)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    questionNumBadgeText: {
        color: '#F59E0B',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    requiredTag: {
        fontSize: 11,
        fontWeight: '700',
        color: '#EF4444',
    },
    optionalTag: {
        fontSize: 11,
        fontWeight: '600',
    },
    questionTitle: {
        fontSize: 16,
        fontWeight: '800',
        lineHeight: 23,
    },
    optionsList: {
        gap: 9,
        marginTop: 4,
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    checkboxBox: {
        width: 20,
        height: 20,
        borderRadius: 6,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
    },
    textInput: {
        minHeight: 110,
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        marginTop: 4,
    },
    footer: {
        borderTopWidth: 1,
        paddingHorizontal: 16,
        paddingTop: 12,
        gap: 12,
    },
    dotsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    dotActive: {
        width: 20,
        backgroundColor: '#F59E0B',
    },
    navButtonsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    prevBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingVertical: 13,
        borderRadius: 14,
        borderWidth: 1,
    },
    prevBtnText: {
        fontSize: 14,
        fontWeight: '700',
    },
    primaryBtn: {
        flex: 1.4,
        backgroundColor: '#F59E0B',
        borderRadius: 14,
        paddingVertical: 13,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    primaryBtnText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '800',
    },
});
