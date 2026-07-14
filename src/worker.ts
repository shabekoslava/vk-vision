import { predictParameters } from './ml';

self.onmessage = async (e) => {
    const { type, taskId, image } = e.data;

    if (type === 'start') {
        try {
            // Уведомляем о начале работы (10%)
            self.postMessage({ type: 'progress', taskId, progress: 10 });
            
            // 1. Декодируем Blob в ImageBitmap для работы вне главного потока
            const bitmap = await createImageBitmap(image);
            
            self.postMessage({ type: 'progress', taskId, progress: 20 });
            
            const width = bitmap.width;
            const height = bitmap.height;
            
            // Используем OffscreenCanvas для извлечения пикселей без DOM API
            const offscreen = new OffscreenCanvas(width, height);
            const ctx = offscreen.getContext('2d') as OffscreenCanvasRenderingContext2D;
            ctx.drawImage(bitmap, 0, 0);
            
            const imageData = ctx.getImageData(0, 0, width, height);
            
            self.postMessage({ type: 'progress', taskId, progress: 30 });
            
            // 2. Вызываем ML-модель для подбора параметров
            const { brightness, contrast, saturation } = await predictParameters(imageData);
            
            self.postMessage({ type: 'progress', taskId, progress: 50 });
            
            // 3. Вспомогательный алгоритм применения параметров
            const data = imageData.data;
            const length = data.length;
            
            const contrastFactor = contrast;
            const saturationFactor = saturation;
            
            for (let i = 0; i < length; i += 4) {
                // Обновляем прогресс-бар по мере прохождения циклом больших кусков (чтобы Worker не подвисал)
                if (i % (width * 4 * 100) === 0) {
                     self.postMessage({ type: 'progress', taskId, progress: 50 + Math.floor((i / length) * 40) });
                }
                
                let r = data[i];
                let g = data[i + 1];
                let b = data[i + 2];
                
                // --- Применение контраста ---
                r = (r - 128) * contrastFactor + 128;
                g = (g - 128) * contrastFactor + 128;
                b = (b - 128) * contrastFactor + 128;
                
                // --- Применение яркости ---
                r += brightness;
                g += brightness;
                b += brightness;
                
                // --- Применение цветности (насыщенности) ---
                // Вычисляем светимость по стандарту преобразования RGB -> Luma
                const lum = 0.2989 * r + 0.5870 * g + 0.1140 * b;
                r = lum + saturationFactor * (r - lum);
                g = lum + saturationFactor * (g - lum);
                b = lum + saturationFactor * (b - lum);
                
                // Ограничиваем значения байтами [0, 255]
                data[i] = Math.max(0, Math.min(255, r));
                data[i + 1] = Math.max(0, Math.min(255, g));
                data[i + 2] = Math.max(0, Math.min(255, b));
            }
            
            self.postMessage({ type: 'progress', taskId, progress: 90 });
            
            // Записываем обновленные пиксели обратно
            ctx.putImageData(imageData, 0, 0);
            
            // Конвертируем Canvas обратно в Blob для отправки на клиент
            const finalBlob = await offscreen.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
            
            self.postMessage({ type: 'completed', taskId, result: finalBlob });
            
        } catch (error: any) {
            self.postMessage({ type: 'error', taskId, error: error.message || 'Ошибка обработки изображения' });
        }
    } else if (type === 'cancel') {
        // Логика отмены задачи (Worker можно убить снаружи или выбросить флаг)
    }
};
