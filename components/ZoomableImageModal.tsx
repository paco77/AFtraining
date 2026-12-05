import React, { useEffect, useState } from 'react';
import {
    Dimensions,
    Image,
    Modal,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react-native';

export interface ZoomablePhoto {
    url: string;
    label?: string;
}

interface ZoomableImageModalProps {
    visible: boolean;
    photos: ZoomablePhoto[];
    initialIndex?: number;
    onClose: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function ZoomableImageModal({
    visible,
    photos,
    initialIndex = 0,
    onClose,
}: ZoomableImageModalProps) {
    const insets = useSafeAreaInsets();
    const [currentIndex, setCurrentIndex] = useState(initialIndex);

    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const savedTranslateX = useSharedValue(0);
    const savedTranslateY = useSharedValue(0);

    const resetTransform = () => {
        scale.value = withTiming(1, { duration: 180 });
        savedScale.value = 1;
        translateX.value = withTiming(0, { duration: 180 });
        translateY.value = withTiming(0, { duration: 180 });
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
    };

    useEffect(() => {
        if (visible) {
            const safeIdx = Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1)));
            setCurrentIndex(safeIdx);
            scale.value = 1;
            savedScale.value = 1;
            translateX.value = 0;
            translateY.value = 0;
            savedTranslateX.value = 0;
            savedTranslateY.value = 0;
        }
    }, [visible, initialIndex, photos.length]);

    const goToIndex = (nextIdx: number) => {
        if (nextIdx < 0 || nextIdx >= photos.length) return;
        setCurrentIndex(nextIdx);
        resetTransform();
    };

    const adjustZoom = (delta: number) => {
        const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, savedScale.value + delta));
        scale.value = withTiming(next, { duration: 180 });
        savedScale.value = next;
        if (next <= 1.01) {
            translateX.value = withTiming(0, { duration: 180 });
            translateY.value = withTiming(0, { duration: 180 });
            savedTranslateX.value = 0;
            savedTranslateY.value = 0;
        }
    };

    const pinchGesture = Gesture.Pinch()
        .onUpdate((e) => {
            const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, savedScale.value * e.scale));
            scale.value = nextScale;
        })
        .onEnd(() => {
            if (scale.value <= 1.05) {
                scale.value = withTiming(1, { duration: 150 });
                savedScale.value = 1;
                translateX.value = withTiming(0, { duration: 150 });
                translateY.value = withTiming(0, { duration: 150 });
                savedTranslateX.value = 0;
                savedTranslateY.value = 0;
            } else {
                savedScale.value = scale.value;
            }
        });

    const panGesture = Gesture.Pan()
        .onUpdate((e) => {
            if (scale.value <= 1) return;
            const maxX = ((scale.value - 1) * SCREEN_WIDTH) / 2;
            const maxY = ((scale.value - 1) * SCREEN_HEIGHT) / 2;
            const nextX = savedTranslateX.value + e.translationX;
            const nextY = savedTranslateY.value + e.translationY;
            translateX.value = Math.max(-maxX, Math.min(maxX, nextX));
            translateY.value = Math.max(-maxY, Math.min(maxY, nextY));
        })
        .onEnd(() => {
            savedTranslateX.value = translateX.value;
            savedTranslateY.value = translateY.value;
        });

    const doubleTapGesture = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            if (savedScale.value > 1.2) {
                scale.value = withTiming(1, { duration: 200 });
                savedScale.value = 1;
                translateX.value = withTiming(0, { duration: 200 });
                translateY.value = withTiming(0, { duration: 200 });
                savedTranslateX.value = 0;
                savedTranslateY.value = 0;
            } else {
                scale.value = withTiming(2.5, { duration: 200 });
                savedScale.value = 2.5;
            }
        });

    const composedGesture = Gesture.Simultaneous(
        pinchGesture,
        panGesture,
        doubleTapGesture
    );

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: scale.value },
        ],
    }));

    const currentPhoto = photos[currentIndex];
    if (!visible || !currentPhoto) return null;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <StatusBar barStyle="light-content" />
            <GestureHandlerRootView style={styles.backdrop}>
                {/* Top Header */}
                <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
                    <View style={styles.labelPill}>
                        <Text style={styles.labelText}>
                            {currentPhoto.label ? `${currentPhoto.label}` : 'Foto'}
                            {photos.length > 1 ? `  ·  ${currentIndex + 1} / ${photos.length}` : ''}
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={styles.closeBtn}
                        onPress={onClose}
                        activeOpacity={0.8}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <X size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>

                {/* Zoomable Image Canvas */}
                <View style={styles.canvas}>
                    <GestureDetector gesture={composedGesture}>
                        <Animated.View style={[styles.imageContainer, animatedStyle]}>
                            <Image
                                source={{ uri: currentPhoto.url }}
                                style={styles.fullImage}
                                resizeMode="contain"
                            />
                        </Animated.View>
                    </GestureDetector>

                    {/* Prev / Next arrows when multiple photos */}
                    {photos.length > 1 && currentIndex > 0 && (
                        <TouchableOpacity
                            style={[styles.navArrow, styles.navArrowLeft]}
                            onPress={() => goToIndex(currentIndex - 1)}
                            activeOpacity={0.8}
                        >
                            <ChevronLeft size={26} color="#FFFFFF" />
                        </TouchableOpacity>
                    )}
                    {photos.length > 1 && currentIndex < photos.length - 1 && (
                        <TouchableOpacity
                            style={[styles.navArrow, styles.navArrowRight]}
                            onPress={() => goToIndex(currentIndex + 1)}
                            activeOpacity={0.8}
                        >
                            <ChevronRight size={26} color="#FFFFFF" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Bottom Controls */}
                <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
                    <Text style={styles.hintText}>Pellizca o toca dos veces para hacer zoom</Text>
                    <View style={styles.controlsRow}>
                        <TouchableOpacity
                            style={styles.controlBtn}
                            onPress={() => adjustZoom(-0.75)}
                            activeOpacity={0.8}
                        >
                            <ZoomOut size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.controlBtn}
                            onPress={resetTransform}
                            activeOpacity={0.8}
                        >
                            <RotateCcw size={17} color="#FFFFFF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.controlBtn}
                            onPress={() => adjustZoom(0.75)}
                            activeOpacity={0.8}
                        >
                            <ZoomIn size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                </View>
            </GestureHandlerRootView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.96)',
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 12,
        zIndex: 10,
    },
    labelPill: {
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 20,
    },
    labelText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
    },
    closeBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    canvas: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    imageContainer: {
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT * 0.72,
        justifyContent: 'center',
        alignItems: 'center',
    },
    fullImage: {
        width: '100%',
        height: '100%',
    },
    navArrow: {
        position: 'absolute',
        top: '50%',
        marginTop: -22,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    navArrowLeft: {
        left: 12,
    },
    navArrowRight: {
        right: 12,
    },
    bottomBar: {
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 10,
    },
    hintText: {
        color: 'rgba(255, 255, 255, 0.6)',
        fontSize: 12,
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    controlBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
});
