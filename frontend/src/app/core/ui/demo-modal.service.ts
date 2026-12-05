import { Injectable, signal } from '@angular/core';

export interface DemoModalData {
  title: string;
  message: string;
  label?: string;
  tone?: 'success' | 'warning' | 'info';
  confirmLabel?: string;
  onConfirm?: () => void;
}

@Injectable({ providedIn: 'root' })
export class DemoModalService {
  readonly modal = signal<DemoModalData | null>(null);

  open(data: DemoModalData): void { this.modal.set(data); }
  close(): void { this.modal.set(null); }
  confirm(): void {
    const action = this.modal()?.onConfirm;
    this.close();
    action?.();
  }
}
