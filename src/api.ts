import { v4 as uuidv4 } from 'uuid';

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'canceled' | 'error';

export interface TaskInfo {
    id: string;
    status: TaskStatus;
    progress: number;
    result: Blob | null;
    error?: string;
}

export interface TaskUpdateEvent {
    taskId: string;
    status: TaskStatus;
    progress: number;
}

type EventCallback = (event: TaskUpdateEvent) => void;

class ImageProcessingAPI {
    private tasks: Map<string, TaskInfo> = new Map();
    private listeners: EventCallback[] = [];
    private worker!: Worker;

    constructor() {
        this.initWorker();
    }

    private initWorker() {
        this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        
        this.worker.onmessage = (e) => {
            const { type, taskId, progress, result, error } = e.data;
            const task = this.tasks.get(taskId);
            if (!task) return;

            if (type === 'progress') {
                task.progress = progress;
                task.status = 'processing';
            } else if (type === 'completed') {
                task.progress = 100;
                task.status = 'completed';
                task.result = result;
            } else if (type === 'error') {
                task.status = 'error';
                task.error = error;
            }

            this.notifyListeners({
                taskId,
                status: task.status,
                progress: task.progress
            });
        };
    }

    public submitTask(imageBlob: Blob): string {
        const taskId = uuidv4();
        
        this.tasks.set(taskId, {
            id: taskId,
            status: 'pending',
            progress: 0,
            result: null
        });

        this.notifyListeners({ taskId, status: 'pending', progress: 0 });

        this.worker.postMessage({ type: 'start', taskId, image: imageBlob });

        return taskId;
    }

    public getTaskStatus(taskId: string): { status: TaskStatus, progress: number } | null {
        const task = this.tasks.get(taskId);
        if (!task) return null;
        return { status: task.status, progress: task.progress };
    }

    public cancelTask(taskId: string): boolean {
        const task = this.tasks.get(taskId);
        if (!task || task.status === 'completed' || task.status === 'error') {
            return false;
        }

        task.status = 'canceled';
        
        // Завершаем текущий поток воркера для мгновенной остановки вычислений
        this.worker.terminate();
        
        // Создаем новый воркер для последующих задач
        this.initWorker();
        
        this.notifyListeners({ taskId, status: 'canceled', progress: task.progress });
        return true;
    }

    public getTaskResult(taskId: string): Blob | null {
        const task = this.tasks.get(taskId);
        if (!task || task.status !== 'completed') {
            return null;
        }
        return task.result;
    }

    public onTaskUpdate(callback: EventCallback): void {
        this.listeners.push(callback);
    }
    
    public offTaskUpdate(callback: EventCallback): void {
        this.listeners = this.listeners.filter(cb => cb !== callback);
    }

    private notifyListeners(event: TaskUpdateEvent) {
        for (const listener of this.listeners) {
            listener(event);
        }
    }
}

export const api = new ImageProcessingAPI();
