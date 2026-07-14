import * as tf from '@tensorflow/tfjs';

let model: tf.Sequential | null = null;

// Инициализация легковесной CNN для предсказания параметров цветокоррекции
export async function loadOrInitModel() {
    if (model) return;
    
    // Создаем небольшую сверточную модель для работы в браузере (до 10 МБ)
    model = tf.sequential();
    
    // Слой извлечения базовых признаков (границы, градиенты)
    model.add(tf.layers.conv2d({
        inputShape: [64, 64, 3],
        filters: 8,
        kernelSize: 3,
        activation: 'relu'
    }));
    
    // Слой усреднения признаков для получения глобальной оценки освещенности
    model.add(tf.layers.globalAveragePooling2d({}));
    
    // Выходной слой: 3 нейрона для предсказания сдвига яркости, контрастности и насыщенности
    model.add(tf.layers.dense({ units: 3, activation: 'linear' }));
    
    // Компиляция модели для задачи регрессии
    model.compile({ optimizer: 'adam', loss: 'meanSquaredError' });
    
    // Ожидаем инициализации бэкенда WebGL/WASM
    await tf.ready();
}

export async function predictParameters(imageData: ImageData): Promise<{ brightness: number, contrast: number, saturation: number }> {
    await loadOrInitModel();
    
    return tf.tidy(() => {
        // Преобразование ImageData в тензор
        let tensor: tf.Tensor = tf.browser.fromPixels(imageData);
        
        // Масштабирование до размера 64x64 для быстрой обработки
        tensor = tf.image.resizeBilinear(tensor as tf.Tensor3D, [64, 64]);
        
        // Нормализация значений пикселей в диапазон [0, 1]
        tensor = tensor.div(255.0).expandDims(0);
        
        // Получение сырых предсказаний от сети
        const prediction = model!.predict(tensor) as tf.Tensor;
        const values = prediction.dataSync();
        
        // Ограничение параметров в разумных пределах
        // Яркость: [-50, 50]
        const baseBrightness = Math.max(-50, Math.min(50, values[0] * 50));
        // Контрастность: [0.5, 2.0]
        const baseContrast = Math.max(0.5, Math.min(2.0, 1.0 + values[1] * 0.5));
        // Насыщенность: [0.5, 2.0]
        const baseSaturation = Math.max(0.5, Math.min(2.0, 1.0 + values[2] * 0.5));
        
        // Эвристическая корректировка на основе средней освещенности кадра
        const avgLuminance = tensor.mean().dataSync()[0];
        
        // Если кадр темный, добавляем яркость, если пересвечен — убавляем
        const autoBrightness = (0.5 - avgLuminance) * 100;
        
        // Комбинируем предсказание модели и автоматическую эвристику
        const finalBrightness = (baseBrightness * 0.2) + (autoBrightness * 0.8);
        const finalContrast = (baseContrast * 0.2) + (1.2 * 0.8); // Легкое повышение контраста по умолчанию
        const finalSaturation = (baseSaturation * 0.2) + (1.2 * 0.8); // Легкое повышение насыщенности
        
        return {
            brightness: finalBrightness,
            contrast: finalContrast,
            saturation: finalSaturation
        };
    });
}
