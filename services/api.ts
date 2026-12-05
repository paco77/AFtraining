import axios from 'axios';
import { Platform } from 'react-native';
import Storage from './storage';

// Nota: 10.0.2.2 es el host para el emulador de Android. 
// Para dispositivos físicos, usa tu IP local (ej: http://192.168.1.XX:8000/api)
export const getBaseUrl = () => {
    // Si la app está compilada para producción, se conecta directamente al servidor oficial
    if (!__DEV__) {
        return 'https://aftraining.skecomponent.mx/api/';
    }

    // Para probar directamente en tu servidor local
    return 'https://aftraining.skecomponent.mx/api/';
};

export const API_HOST = getBaseUrl().replace('/api/', '');

const api = axios.create({
    baseURL: getBaseUrl(),
    timeout: 10000, // 10 segundos de límite para evitar bloqueos
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
});

// Interceptor para añadir el token a las peticiones
api.interceptors.request.use(async (config) => {
    const token = await Storage.getItem('auth_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    if (config.url && config.url.startsWith('/')) {
        config.url = config.url.substring(1);
    }

    if (config.data instanceof FormData) {
        if (Platform.OS === 'web') {
            delete config.headers['Content-Type'];
        } else {
            config.headers['Content-Type'] = 'multipart/form-data';
            config.transformRequest = (data) => data;
        }
    }

    // Debug: Log the full URL
    const separator = config.baseURL?.endsWith('/') || config.url?.startsWith('/') ? '' : '/';
    const fullUrl = `${config.baseURL || ''}${separator}${config.url || ''}`;
    console.log(`[API Request] ${config.method?.toUpperCase()} ${fullUrl}`);

    return config;
});

// Interceptor para manejar respuestas, especialmente errores de autenticación (401)
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (error.response) {
            const status = error.response.status;
            // Solo logeamos como error real si es un fallo del servidor (500+)
            if (status >= 500) {
                console.error(`[API Server Error] ${status} | ${error.config?.url}`);
            } else {
                // 422, 401, etc son errores de 'lógica' o 'validación' esperados
                console.log(`[API Info] Status: ${status} | ${error.config?.url}`);
            }
        } else {
            console.error('[API Connection Error]:', error.message);
        }

        if (error.response && error.response.status === 401) {
            const token = await Storage.getItem('auth_token');
            if (token) {
                // Solo advertimos y limpiamos si realmente había un token que falló
                console.warn('Sesión expirada o token inválido (401). Limpiando almacenamiento.');
                await Storage.deleteItem('auth_token');
                await Storage.deleteItem('user_data');
            }
        }
        return Promise.reject(error);
    }
);

export const getFoodsCatalog = async (params?: { category_id?: string | number; query?: string }) => {
    try {
        const response = await api.get('/foods/search', { params });
        return response.data;
    } catch (error: any) {
        if (error?.response?.status === 404) {
            console.warn('[Foods Catalog] 404: /api/foods/search no está disponible en el servidor configurado (' + getBaseUrl() + '). Despliega aft-api o cambia getBaseUrl() a tu backend local.');
        } else {
            console.error('Error fetching foods catalog:', error);
        }
        throw error;
    }
};

export const searchFatSecretFoods = async (query: string) => {
    try {
        const response = await api.get('/fatsecret/search', { params: { query } });
        return response.data;
    } catch (error) {
        console.error('Error searching FatSecret foods:', error);
        throw error;
    }
};

export const getFatSecretFoodDetails = async (id: string) => {
    try {
        const response = await api.get(`/fatsecret/food/${id}`);
        return response.data;
    } catch (error) {
        console.error('Error getting FatSecret food details:', error);
        throw error;
    }
};

export const parseQuantity = (str: string | number): number => {
    if (typeof str === 'number') return isNaN(str) || !isFinite(str) ? 0 : str;
    if (!str || typeof str !== 'string') return 0;
    const cleaned = str.trim().replace(',', '.');
    if (!cleaned) return 0;

    // Check for mixed fraction like "1 1/2", "2 1/3", "1-1/2"
    if (cleaned.includes(' ') || cleaned.includes('-')) {
        const parts = cleaned.split(/[\s-]+/).filter(Boolean);
        if (parts.length === 2) {
            const whole = parseFloat(parts[0]);
            const frac = parseQuantity(parts[1]);
            if (!isNaN(whole) && !isNaN(frac)) {
                return whole + frac;
            }
        }
    }

    // Check for simple fraction like "1/2", "1/3", "1/4", "3/4"
    if (cleaned.includes('/')) {
        const [numStr, denStr] = cleaned.split('/');
        const num = parseFloat(numStr);
        const den = parseFloat(denStr);
        if (!isNaN(num) && !isNaN(den) && den !== 0) {
            return num / den;
        }
        return 0;
    }

    const parsed = parseFloat(cleaned);
    return isNaN(parsed) || !isFinite(parsed) ? 0 : parsed;
};

const safeNum = (v: any, fallback = 0): number => {
    const n = Number(v);
    return isNaN(n) || !isFinite(n) ? fallback : n;
};

const formatFoodForApi = (food: any, defaultOption: 1 | 2 = 1) => {
    if (!food) {
        return {
            fatsecret_food_id: `manual_${Date.now()}`,
            name: 'Alimento',
            serving_size: '1',
            serving_unit: 'g',
            calories: 0,
            protein: 0,
            carbs: 0,
            fat: 0,
            option: defaultOption,
        };
    }
    const rawFoodId = food.fatsecret_food_id || food.id;
    const safeFoodId = rawFoodId
        ? String(rawFoodId)
        : `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const rawAmount = food.amountText !== undefined && food.amountText !== null
        ? String(food.amountText).trim()
        : (food.serving_size !== undefined && food.serving_size !== null
            ? String(food.serving_size).trim()
            : (food.servingSize ? String(food.servingSize).replace(/[^0-9./\s,-]/g, '').trim() : '1'));

    const safeServingSize = rawAmount
        ? (rawAmount.includes('/') ? rawAmount : String(parseQuantity(rawAmount) || 1))
        : '1';

    const multiplier = (food.amountMultiplier === undefined || isNaN(Number(food.amountMultiplier)))
        ? 1
        : safeNum(food.amountMultiplier, 1);

    const safeUnit = String(
        food.unit || food.serving_unit || (typeof food.servingSize === 'string' ? food.servingSize.replace(/[0-9./\s,-]/g, '').trim() : '') || 'g'
    );

    const optVal = food.option === 2 || defaultOption === 2 ? 2 : 1;

    return {
        fatsecret_food_id: safeFoodId,
        name: String(food.name || 'Alimento'),
        serving_size: String(safeServingSize),
        serving_unit: safeUnit,
        calories: Math.round(safeNum(food.calories) * multiplier * 100) / 100,
        protein: Math.round(safeNum(food.protein) * multiplier * 100) / 100,
        carbs: Math.round(safeNum(food.carbs) * multiplier * 100) / 100,
        fat: Math.round(safeNum(food.fat) * multiplier * 100) / 100,
        option: optVal,
    };
};

const formatMealsForApi = (parsedMeals: any[]) => {
    return (parsedMeals || []).map((meal: any, mealIdx: number) => {
        if (!meal) {
            return {
                name: `Comida ${mealIdx + 1}`,
                time: null,
                foods: [],
                foods_option_1: [],
                foods_option_2: [],
            };
        }
        const safeMealName = (meal.name && String(meal.name).trim())
            ? String(meal.name).trim()
            : `Comida ${mealIdx + 1}`;
        const safeTime = (meal.time !== undefined && meal.time !== null && String(meal.time).trim() !== '')
            ? String(meal.time).trim()
            : null;

        const rawOpt1 = Array.isArray(meal.foods_option_1)
            ? meal.foods_option_1
            : (Array.isArray(meal.foods) ? meal.foods.filter((f: any) => !f || !f.option || Number(f.option) === 1) : []);

        const rawOpt2 = Array.isArray(meal.foods_option_2)
            ? meal.foods_option_2
            : (Array.isArray(meal.foodsOption2)
                ? meal.foodsOption2
                : (Array.isArray(meal.foods) ? meal.foods.filter((f: any) => f && Number(f.option) === 2) : []));

        const formattedOpt1 = rawOpt1.map((food: any) => formatFoodForApi(food, 1));
        const formattedOpt2 = rawOpt2.map((food: any) => formatFoodForApi(food, 2));

        return {
            name: safeMealName,
            time: safeTime,
            foods: formattedOpt1,
            foods_option_1: formattedOpt1,
            foods_option_2: formattedOpt2,
        };
    });
};

export const saveNutritionPlan = async (rawData: any) => {
    try {
        let parsedMeals = [];
        try {
            parsedMeals = typeof rawData.meals_data === 'string' ? JSON.parse(rawData.meals_data) : (rawData.meals || rawData.meals_data || []);
        } catch (e) {
            console.error('Failed to parse meals_data', e);
        }

        const formattedMeals = formatMealsForApi(parsedMeals);

        const totalCals = safeNum(rawData.target_calories) || safeNum(rawData.total_calories);
        const proteinGrams = safeNum(rawData.protein_grams) || safeNum(rawData.total_protein);
        const lipidGrams = safeNum(rawData.lipid_grams) || safeNum(rawData.total_fat);
        const carbGrams = safeNum(rawData.carb_grams) || safeNum(rawData.total_carbs);

        const pPct = totalCals > 0 ? (proteinGrams * 4 / totalCals * 100).toFixed(0) : '0';
        const fPct = totalCals > 0 ? (lipidGrams * 9 / totalCals * 100).toFixed(0) : '0';
        const cPct = totalCals > 0 ? (carbGrams * 4 / totalCals * 100).toFixed(0) : '0';

        const parsedClientId = rawData.client_id !== undefined && rawData.client_id !== null && rawData.client_id !== 'template' && rawData.client_id !== ''
            ? Number(rawData.client_id)
            : null;
        const clientIdVal = parsedClientId && !isNaN(parsedClientId) && parsedClientId > 0 ? parsedClientId : null;

        const userNotes = rawData.notes !== undefined && rawData.notes !== null ? String(rawData.notes) : '';
        const planData = {
            client_id: clientIdVal,
            name: String(rawData.name || `Plan Nutricional - ${rawData.date || new Date().toISOString().split('T')[0]}`),
            description: (userNotes ? `${userNotes}\n\n` : '') + `Objetivo: ${rawData.objective || 'Mantenimiento'} | Fórmula: ${rawData.formula || 'mifflin'} | Macros (%): P${pPct} F${fPct} C${cPct} | Calorías Objetivo: ${totalCals}kcal`,
            notes: userNotes,
            tdee: safeNum(rawData.tdee),
            target_calories: totalCals,
            gender: String(rawData.gender || 'Hombre'),
            weight: safeNum(rawData.weight),
            height: safeNum(rawData.height),
            age: Math.round(safeNum(rawData.age)),
            activity_level: String(rawData.activity_level !== undefined && rawData.activity_level !== null && String(rawData.activity_level).trim() !== '' ? rawData.activity_level : '1.2'),
            formula: String(rawData.formula || 'mifflin'),
            objective: String(rawData.objective || 'Mantenimiento'),
            caloric_adjustment: safeNum(rawData.caloric_adjustment),
            total_calories: totalCals,
            total_protein: proteinGrams,
            total_carbs: carbGrams,
            total_fat: lipidGrams,
            meals: formattedMeals,
            meals_data: JSON.stringify(formattedMeals)
        };

        const response = await api.post('/nutrition-plans', planData);
        return response.data;
    } catch (error) {
        console.error('Error saving nutrition plan:', error);
        throw error;
    }
};

export const updateNutritionPlan = async (id: string | number, rawData: any) => {
    try {
        let parsedMeals = [];
        try {
            parsedMeals = typeof rawData.meals_data === 'string' ? JSON.parse(rawData.meals_data) : (rawData.meals || rawData.meals_data || []);
        } catch (e) {
            console.error('Failed to parse meals_data', e);
        }

        const formattedMeals = formatMealsForApi(parsedMeals);

        const totalCals = safeNum(rawData.target_calories) || safeNum(rawData.total_calories);
        const proteinGrams = safeNum(rawData.protein_grams) || safeNum(rawData.total_protein);
        const lipidGrams = safeNum(rawData.lipid_grams) || safeNum(rawData.total_fat);
        const carbGrams = safeNum(rawData.carb_grams) || safeNum(rawData.total_carbs);

        const pPct = totalCals > 0 ? (proteinGrams * 4 / totalCals * 100).toFixed(0) : '0';
        const fPct = totalCals > 0 ? (lipidGrams * 9 / totalCals * 100).toFixed(0) : '0';
        const cPct = totalCals > 0 ? (carbGrams * 4 / totalCals * 100).toFixed(0) : '0';

        const parsedClientIdUpdate = rawData.client_id !== undefined && rawData.client_id !== null && rawData.client_id !== 'template' && rawData.client_id !== ''
            ? Number(rawData.client_id)
            : null;
        const clientIdVal = parsedClientIdUpdate && !isNaN(parsedClientIdUpdate) && parsedClientIdUpdate > 0 ? parsedClientIdUpdate : null;

        const userNotesUpdate = rawData.notes !== undefined && rawData.notes !== null ? String(rawData.notes) : '';
        const planData = {
            client_id: clientIdVal,
            name: String(rawData.name || `Plan Nutricional - ${rawData.date || new Date().toISOString().split('T')[0]}`),
            description: (userNotesUpdate ? `${userNotesUpdate}\n\n` : '') + `Objetivo: ${rawData.objective || 'Mantenimiento'} | Fórmula: ${rawData.formula || 'mifflin'} | Macros (%): P${pPct} F${fPct} C${cPct} | Calorías Objetivo: ${totalCals}kcal`,
            notes: userNotesUpdate,
            tdee: safeNum(rawData.tdee),
            target_calories: totalCals,
            gender: String(rawData.gender || 'Hombre'),
            weight: safeNum(rawData.weight),
            height: safeNum(rawData.height),
            age: Math.round(safeNum(rawData.age)),
            activity_level: String(rawData.activity_level !== undefined && rawData.activity_level !== null && String(rawData.activity_level).trim() !== '' ? rawData.activity_level : '1.2'),
            formula: String(rawData.formula || 'mifflin'),
            objective: String(rawData.objective || 'Mantenimiento'),
            caloric_adjustment: safeNum(rawData.caloric_adjustment),
            total_calories: totalCals,
            total_protein: proteinGrams,
            total_carbs: carbGrams,
            total_fat: lipidGrams,
            meals: formattedMeals,
            meals_data: JSON.stringify(formattedMeals)
        };

        const response = await api.put(`/nutrition-plans/${id}`, planData);
        return response.data;
    } catch (error) {
        console.error('Error updating nutrition plan:', error);
        throw error;
    }
};

// ── Pasos Diarios ───────────────────────────────

export const getUserStepLogs = async () => {
    try {
        const response = await api.get('/steps');
        return response.data;
    } catch (error) {
        console.error('Error getting step logs:', error);
        throw error;
    }
};

export const saveUserSteps = async (steps: number, date?: string) => {
    try {
        const response = await api.post('/steps', { steps, date });
        return response.data;
    } catch (error) {
        console.error('Error saving user steps:', error);
        throw error;
    }
};

export default api;
