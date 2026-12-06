import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_URL } from '../../../../core/config/api';
import { SessionService } from '../../../../core/auth/session.service';
import { LanguageService } from '../../../../core/i18n/language.service';
import { DemoModalService } from '../../../../core/ui/demo-modal.service';

// Whitelist application (/whitelist). Moved out of PortalPage; same form, same POST, same template and styles.
// What the visitor sees comes from the real session (session.user()); the server validates the application.
@Component({
  selector: 'nr-whitelist-page',
  standalone: true,
  imports: [NgIf, ReactiveFormsModule, RouterLink],
  templateUrl: './whitelist-page.html',
  styleUrl: './whitelist-page.scss'
})
export class WhitelistPage {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly modal = inject(DemoModalService);
  readonly session = inject(SessionService);

  readonly sendingApplication = signal(false);
  readonly whitelistForm = this.fb.group({
    characterName: ['', [Validators.required, Validators.minLength(3)]],
    age: [null as number | null, [Validators.required, Validators.min(18), Validators.max(99)]],
    experience: ['', [Validators.required, Validators.minLength(30)]],
    scenario: ['', [Validators.required, Validators.minLength(50)]],
    agree: [false, Validators.requiredTrue]
  });

  tr(en: string | number, ar: string | number): string { return this.language.tr(en, ar); }

  submitWhitelist(): void {
    this.whitelistForm.markAllAsTouched();
    if (this.whitelistForm.invalid || this.sendingApplication()) return;
    this.sendingApplication.set(true);

    this.http
      .post(`${API_URL}/whitelist/applications`, this.whitelistForm.getRawValue(), { withCredentials: true })
      .subscribe({
        next: () => {
          this.sendingApplication.set(false);
          this.whitelistForm.reset();
          this.session.load();
          this.modal.open({ title: this.tr('Application submitted', 'تم إرسال الطلب'), message: this.tr('Your application is waiting for staff review.', 'طلبك في انتظار مراجعة الإدارة.'), tone: 'success' });
        },
        error: (error: HttpErrorResponse) => {
          this.sendingApplication.set(false);
          const message = error.status === 401 ? this.tr('Please log in with Discord first.', 'يرجى تسجيل الدخول عبر ديسكورد أولاً.')
            : error.status === 409 ? this.tr('You already have a pending or approved application.', 'لديك طلب قيد المراجعة أو مقبول بالفعل.')
            : error.status === 400 ? this.tr('Check your answers and their length.', 'تحقق من إجاباتك وطولها.')
            : this.tr('Could not send the application.', 'تعذر إرسال الطلب.');
          this.modal.open({ title: this.tr('Application not sent', 'لم يتم إرسال الطلب'), message, tone: 'warning' });
        }
      });
  }
}
