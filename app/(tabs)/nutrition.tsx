import { MealFood, NutritionPlan, NutritionPlanMeal, FatSecretFood } from '@/constants/NutritionTypes';
import { Spacing, borderRadius } from '@/constants/theme';
import { useNutrition } from '@/context/NutritionContext';
import { useTheme } from '@/context/ThemeContext';
import { useUser } from '@/context/UserContext';
import { showToast } from '@/services/toast';
import {
    Apple,
    ArrowLeft,
    ArrowRight,
    Check,
    Plus,
    Search,
    Trash2,
    X
} from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState, useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function NutritionScreen() {
    const { plans, fetchPlans, addPlan, deletePlan, searchFoods, getFoodDetails } = useNutrition();
    const { currentUser, clients } = useUser();
    const router = useRouter();
    const { filter } = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const { colors, mode } = useTheme();
    const styles = useMemo(() => getStyles(colors, mode), [colors, mode]);

    const [refreshing, setRefreshing] = useState(false);
    const [expandedNutritionPlan, setExpandedNutritionPlan] = useState<string | number | null>(null);
    const [coachFilter, setCoachFilter] = useState<'all' | 'me' | 'templates'>('all');

    useEffect(() => {
        if (filter === 'me') {
            setCoachFilter('me');
        }
    }, [filter]);

    const isCoach = currentUser?.role === 'coach';
    const isIndependent = currentUser?.role === 'independiente';
    const canManageNutrition = isCoach || isIndependent;

    const filteredPlans = useMemo(() => {
        if (!currentUser) return [];
        if (isCoach) {
            if (coachFilter === 'me') {
                return plans.filter(p => String(p.client_id) === String(currentUser.id));
            }
            if (coachFilter === 'templates') {
                return plans.filter(p => p.client_id === null);
            }
            return plans;
        }
        if (isIndependent) {
            return plans.filter(p => String(p.client_id) === String(currentUser.id) || String(p.coach_id) === String(currentUser.id));
        }
        return plans.filter(p => String(p.client_id) === String(currentUser.id));
    }, [plans, currentUser, isCoach, isIndependent, coachFilter]);

    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchPlans();
        setRefreshing(false);
    }, [fetchPlans]);

    const handleCreatePlan = () => {
        router.push({
            pathname: '/client/nutrition/[id]',
            params: { id: String(currentUser?.id || '') }
        });
    };

    return (
        <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            
            {isCoach && (
                <View style={{ flexDirection: 'row', padding: Spacing.md, gap: 8, paddingBottom: 0 }}>
                    <TouchableOpacity 
                        style={[styles.clientChip, coachFilter === 'all' && styles.clientChipActive]} 
                        onPress={() => setCoachFilter('all')}
                    >
                        <Text style={[styles.clientChipText, coachFilter === 'all' && styles.clientChipTextActive]}>Todos</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={[styles.clientChip, coachFilter === 'me' && styles.clientChipActive]} 
                        onPress={() => setCoachFilter('me')}
                    >
                        <Text style={[styles.clientChipText, coachFilter === 'me' && styles.clientChipTextActive]}>Mis Dietas</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={[styles.clientChip, coachFilter === 'templates' && styles.clientChipActive]} 
                        onPress={() => setCoachFilter('templates')}
                    >
                        <Text style={[styles.clientChipText, coachFilter === 'templates' && styles.clientChipTextActive]}>Plantillas</Text>
                    </TouchableOpacity>
                </View>
            )}

            {filteredPlans.length === 0 ? (
                <ScrollView contentContainerStyle={[styles.emptyState, { paddingBottom: Math.max(insets.bottom, 24) + 60 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}>
                    <View style={styles.emptyIconContainer}>
                        <Apple size={36} color={colors.textMuted} />
                    </View>
                    <Text style={styles.emptyText}>Sin dietas todavía</Text>
                    <Text style={styles.emptySubtext}>Crea o asigna el primer plan de nutrición</Text>
                    {canManageNutrition && (
                        <TouchableOpacity style={styles.emptyCta} onPress={handleCreatePlan}>
                            <Plus size={16} color={colors.on_primary || '#fff'} />
                            <Text style={styles.emptyCtaText}>Crear Dieta</Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            ) : (
                <FlatList
                    data={filteredPlans}
                    keyExtractor={(item) => item.id.toString()}
                    contentContainerStyle={[styles.plansList, { paddingBottom: Math.max(insets.bottom, 24) + 80 }]}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
                    renderItem={({ item }) => {
                        const isExpanded = expandedNutritionPlan === item.id;
                        return (
                            <View style={styles.planCard}>
                                <TouchableOpacity 
                                    activeOpacity={0.7} 
                                    onPress={() => setExpandedNutritionPlan(isExpanded ? null : item.id)}
                                >
                                    <View style={styles.planHeader}>
                                        <Text style={styles.planTitle}>{item.name}</Text>
                                        {canManageNutrition && (
                                            <TouchableOpacity onPress={() => deletePlan(item.id)}>
                                                <Trash2 size={18} color={colors.danger} />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                    <Text style={styles.planMacros}>🍎 {Math.round(item.total_calories)} kcal · P: {Math.round(item.total_protein)}g · C: {Math.round(item.total_carbs)}g</Text>
                                    {!isExpanded && (
                                        <View style={styles.planMeals}>
                                            {item.meals.map((m, i) => (
                                                <View key={i} style={styles.planMealRow}>
                                                    <Text style={styles.planMealTitle}>{m.name}</Text>
                                                    <Text style={styles.planMealFoods}>{m.foods.length} alimentos</Text>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </TouchableOpacity>

                                {isExpanded && (
                                    <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16 }}>
                                        {(item.gender || item.weight || item.objective) && (
                                            <View style={styles.planDetailsContainer}>
                                                <Text style={styles.planDetailsTitle}>Detalles del Cálculo:</Text>
                                                <View style={styles.planDetailsGrid}>
                                                    {item.gender && <Text style={styles.planDetailText}>• Género: {item.gender}</Text>}
                                                    {item.age && <Text style={styles.planDetailText}>• Edad: {item.age} años</Text>}
                                                    {item.weight && <Text style={styles.planDetailText}>• Peso: {item.weight} kg</Text>}
                                                    {item.height && <Text style={styles.planDetailText}>• Altura: {item.height} cm</Text>}
                                                    {item.activity_level && <Text style={styles.planDetailText}>• Nivel Actividad: {item.activity_level}</Text>}
                                                    {item.formula && <Text style={styles.planDetailText}>• Fórmula: {item.formula === 'mifflin' ? 'Mifflin-St Jeor' : item.formula === 'harris' ? 'Harris-Benedict' : 'Tinsley'}</Text>}
                                                    {item.objective && <Text style={styles.planDetailText}>• Objetivo: {item.objective}</Text>}
                                                    {item.caloric_adjustment != null && <Text style={styles.planDetailText}>• Ajuste Calórico: {item.caloric_adjustment} kcal</Text>}
                                                </View>
                                            </View>
                                        )}

                                        {item.meals?.map((meal: any, index: number) => {
                                            const opt1Foods = (meal.foods_option_1 && meal.foods_option_1.length > 0)
                                                ? meal.foods_option_1
                                                : meal.foods?.filter((f: any) => !f.option || f.option === 1) || [];
                                            const opt2Foods = (meal.foods_option_2 && meal.foods_option_2.length > 0)
                                                ? meal.foods_option_2
                                                : meal.foods?.filter((f: any) => f.option === 2) || [];
                                            const hasOpt2 = opt2Foods.length > 0;

                                            return (
                                                <View key={meal.id || index} style={{ marginBottom: 14 }}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                                        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{meal.name}</Text>
                                                        {meal.time ? (
                                                            <Text style={{ fontSize: 12, color: colors.textMuted, fontWeight: '600' }}>
                                                                🕒 {meal.time}
                                                            </Text>
                                                        ) : null}
                                                    </View>

                                                    {/* Opción 1 */}
                                                    {opt1Foods.length > 0 && (
                                                        <View style={{ marginBottom: hasOpt2 ? 6 : 0, paddingLeft: 4 }}>
                                                            {hasOpt2 && (
                                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                                                    <View style={{ backgroundColor: colors.primary + '20', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>Opción 1</Text>
                                                                    </View>
                                                                </View>
                                                            )}
                                                            {opt1Foods.map((food: any, idx: number) => (
                                                                <Text key={food.id || idx} style={{ fontSize: 13, color: colors.text, marginBottom: 3, fontWeight: '500', paddingLeft: hasOpt2 ? 6 : 4 }}>
                                                                    • {food.name} · {food.serving_size} {food.serving_unit}
                                                                    {food.calories != null ? ` (${Math.round(food.calories)} kcal)` : ''}
                                                                </Text>
                                                            ))}
                                                        </View>
                                                    )}

                                                    {/* Opción 2 */}
                                                    {hasOpt2 && (
                                                        <View style={{ marginTop: 4, paddingLeft: 4 }}>
                                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                                                <View style={{ backgroundColor: 'rgba(168, 85, 247, 0.2)', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                                                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#A855F7' }}>Opción 2</Text>
                                                                </View>
                                                            </View>
                                                            {opt2Foods.map((food: any, idx: number) => (
                                                                <Text key={food.id || idx} style={{ fontSize: 13, color: colors.text, marginBottom: 3, fontWeight: '500', paddingLeft: 6 }}>
                                                                    • {food.name} · {food.serving_size} {food.serving_unit}
                                                                    {food.calories != null ? ` (${Math.round(food.calories)} kcal)` : ''}
                                                                </Text>
                                                            ))}
                                                        </View>
                                                    )}
                                                </View>
                                            );
                                        })}

                                        {(item.notes || (item.description && !item.description.startsWith('Objetivo:'))) && (
                                            <View style={{ marginTop: 12, backgroundColor: mode === 'dark' ? colors.surface_lowest || '#000000' : '#EDF2F7', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}>
                                                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primary, marginBottom: 4 }}>Comentarios e Indicaciones:</Text>
                                                <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>
                                                    {item.notes || item.description?.split('Objetivo:')[0].trim()}
                                                </Text>
                                            </View>
                                        )}

                                        {item.additional_comments ? (
                                            <View style={{ marginTop: 12, backgroundColor: mode === 'dark' ? colors.surface_lowest || '#000000' : '#EDF2F7', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}>
                                                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primary, marginBottom: 4 }}>Comentarios Adicionales:</Text>
                                                <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>
                                                    {item.additional_comments}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                )}
                            </View>
                        );
                    }}
                />
            )}

            {canManageNutrition && (
                <TouchableOpacity style={[styles.fab, { bottom: Math.max(insets.bottom, 24) + 16 }]} onPress={handleCreatePlan}>
                    <Plus size={24} color={colors.on_primary || '#fff'} />
                </TouchableOpacity>
            )}

        </KeyboardAvoidingView>
    );
}

// ─── Styles ───
const getStyles = (colors: any, mode: 'dark' | 'light') => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Empty State
    emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
    emptyIconContainer: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md, borderWidth: 1, borderColor: colors.border },
    emptyText: { color: colors.text, fontSize: 18, fontWeight: '700' },
    emptySubtext: { color: colors.textMuted, fontSize: 14, marginTop: 6, marginBottom: Spacing.lg },
    emptyCta: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: borderRadius.lg },
    emptyCtaText: { color: colors.on_primary || '#fff', fontSize: 18, fontWeight: '700' },

    // Plan Card
    plansList: { padding: Spacing.md, paddingBottom: 100 },
    planCard: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: Spacing.md, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
    planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    planTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    planMacros: { color: colors.textMuted, fontSize: 14, marginBottom: 12 },
    planMeals: { gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
    planMealRow: { flexDirection: 'row', justifyContent: 'space-between' },
    planMealTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
    planMealFoods: { color: colors.primary, fontSize: 12 },

    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 5 },

    planDetailsContainer: {
        backgroundColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
    },
    planDetailsTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 8,
    },
    planDetailsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    planDetailText: {
        fontSize: 12,
        color: colors.textMuted,
        width: '48%',
    },

    clientChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    clientChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    clientChipText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textMuted,
    },
    clientChipTextActive: {
        color: colors.on_primary || '#fff',
        fontWeight: '700',
    },
});
