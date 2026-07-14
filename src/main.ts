import './style.css'
import { api, type TaskUpdateEvent } from './api';

const uploadSection = document.getElementById('upload-section')!;
const processingSection = document.getElementById('processing-section')!;
const resultSection = document.getElementById('result-section')!;

const dropZone = document.getElementById('drop-zone')!;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const browseBtn = document.getElementById('browse-btn')!;

const progressBar = document.getElementById('progress-bar')!;
const progressText = document.getElementById('progress-text')!;
const cancelBtn = document.getElementById('cancel-btn')!;

const originalImg = document.getElementById('original-img') as HTMLImageElement;
const enhancedImg = document.getElementById('enhanced-img') as HTMLImageElement;
const downloadBtn = document.getElementById('download-btn')!;
const newTaskBtn = document.getElementById('new-task-btn')!;

let currentTaskId: string | null = null;
let originalBlobUrl: string | null = null;
let enhancedBlobUrl: string | null = null;

// --- Обработчики Drag & Drop ---
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e: Event) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
});

dropZone.addEventListener('drop', handleDrop, false);
browseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
    if (fileInput.files?.length) {
        handleFiles(fileInput.files);
    }
});

function handleDrop(e: DragEvent) {
    const dt = e.dataTransfer;
    if (dt && dt.files) {
        handleFiles(dt.files);
    }
}

function handleFiles(files: FileList) {
    const file = files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        alert('Пожалуйста, загрузите изображение (JPG, PNG, BMP, HEIC).');
        return;
    }

    // Проверяем, что изображение не превышает 15 Мп (15 000 000 пикселей)
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const totalPixels = img.width * img.height;
        if (totalPixels > 15000000) {
            alert(`Ошибка: Изображение слишком большое. Ваш файл: ${(totalPixels / 1000000).toFixed(1)} Мп. Максимально допустимо: 15 Мп.`);
            return;
        }
        startProcessing(file);
    };
    img.src = objectUrl;
}

// --- Логика обработки ---
function startProcessing(file: File) {
    // Обновление UI
    uploadSection.classList.add('hidden');
    resultSection.classList.add('hidden');
    processingSection.classList.remove('hidden');

    progressBar.style.width = '0%';
    progressText.innerText = 'Подготовка изображения...';

    // Сохраняем оригинал для отображения
    if (originalBlobUrl) URL.revokeObjectURL(originalBlobUrl);
    originalBlobUrl = URL.createObjectURL(file);
    originalImg.src = originalBlobUrl;

    // Вызов API обработки
    api.onTaskUpdate(onTaskUpdate);
    currentTaskId = api.submitTask(file);
}

function onTaskUpdate(event: TaskUpdateEvent) {
    if (event.taskId !== currentTaskId) return;

    if (event.status === 'processing' || event.status === 'pending') {
        progressBar.style.width = `${event.progress}%`;
        progressText.innerText = `Обработка изображения... (${event.progress}%)`;
    } else if (event.status === 'completed') {
        progressBar.style.width = '100%';
        progressText.innerText = 'Завершено!';
        
        setTimeout(() => showResult(event.taskId), 500);
    } else if (event.status === 'error') {
        alert('Произошла ошибка при обработке.');
        resetUI();
    } else if (event.status === 'canceled') {
        resetUI();
    }
}

function showResult(taskId: string) {
    const resultBlob = api.getTaskResult(taskId);
    if (!resultBlob) return;

    if (enhancedBlobUrl) URL.revokeObjectURL(enhancedBlobUrl);
    enhancedBlobUrl = URL.createObjectURL(resultBlob);
    enhancedImg.src = enhancedBlobUrl;

    processingSection.classList.add('hidden');
    resultSection.classList.remove('hidden');

    api.offTaskUpdate(onTaskUpdate);
}

// --- Обработчики кнопок ---
cancelBtn.addEventListener('click', () => {
    if (currentTaskId) {
        api.cancelTask(currentTaskId);
        progressText.innerText = 'Отмена...';
    }
});

downloadBtn.addEventListener('click', () => {
    if (!enhancedBlobUrl) return;
    const a = document.createElement('a');
    a.href = enhancedBlobUrl;
    a.download = 'vk_vision_enhanced.jpg';
    a.click();
});

newTaskBtn.addEventListener('click', resetUI);

function resetUI() {
    currentTaskId = null;
    uploadSection.classList.remove('hidden');
    processingSection.classList.add('hidden');
    resultSection.classList.add('hidden');
    fileInput.value = '';
}
