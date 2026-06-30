import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { AuthService, DirectoryOption } from './auth.service';
import { db } from './firebase';

type PortalMode = 'login' | 'register';
type ToastTone = 'error' | 'success' | 'info';

@Component({
  selector: 'app-auth-portal-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './auth-portal.page.html',
  styleUrl: './auth-portal.page.css',
})
export class AuthPortalPage {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mode = signal<PortalMode>('login');
  protected readonly customers = signal<DirectoryOption[]>([]);
  protected readonly roles = signal<DirectoryOption[]>([]);
  protected readonly loadingCatalogs = signal(false);
  protected readonly submitting = signal(false);
  protected readonly toast = signal<{ tone: ToastTone; text: string } | null>(null);

  protected readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly registerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.minLength(8)]],
    address: ['', [Validators.required, Validators.minLength(8)]],
    shift: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required, Validators.minLength(8)]],
    customerId: ['', [Validators.required]],
    roleId: ['', [Validators.required]],
  });

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.route.data
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        const nextMode = (data['mode'] ?? 'login') as PortalMode;
        this.mode.set(nextMode);
        this.clearToast();

        if (nextMode === 'register') {
          void this.loadCatalogs();
        }
      });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (this.mode() !== 'login') {
          return;
        }

        if (params.get('registered') === '1') {
          this.showToast('success', 'Tu cuenta fue creada. Revisa tu correo, valida el email y luego inicia sesión.');
        } else if (params.get('verified') === 'required') {
          this.showToast('info', 'Necesitas verificar tu correo antes de entrar al home.');
        }
      });
  }

  protected isRegisterMode() {
    return this.mode() === 'register';
  }

  protected async submitLogin() {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.showToast('error', 'Escribe un correo y contraseña válidos para entrar.');
      return;
    }

    this.submitting.set(true);
    this.clearToast();

    try {
      const { email, password } = this.loginForm.getRawValue();
      await this.authService.login(email.trim(), password);
      await this.router.navigateByUrl('/home');
    } catch (error) {
      this.showToast('error', this.toMessage(error, 'No pudimos iniciar sesión. Revisa tus datos e inténtalo otra vez.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async submitRegister() {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      this.showToast('error', this.requiredFieldsMessage());
      return;
    }

    const value = this.registerForm.getRawValue();

    if (value.password !== value.confirmPassword) {
      this.showToast('error', 'La contraseña y su confirmación no coinciden.');
      return;
    }

    const customer = this.customers().find((item) => item.id === value.customerId);
    const role = this.roles().find((item) => item.id === value.roleId);

    if (!customer || !role) {
      this.showToast('error', 'Selecciona una unidad médica válida y un rol activo para continuar.');
      return;
    }

    this.submitting.set(true);
    this.clearToast();

    try {
      await this.authService.registerAdministrator({
        name: value.name.trim(),
        email: value.email.trim(),
        phone: value.phone.trim(),
        address: value.address.trim(),
        shift: value.shift,
        password: value.password,
        customer,
        role,
      });

      this.registerForm.reset();
      this.showToast('success', 'Administrador registrado. Enviamos el correo de verificación.');

      await this.router.navigate(['/login'], {
        queryParams: { registered: '1' },
      });
    } catch (error) {
      this.showToast(
        'error',
        this.toMessage(
          error,
          'No pudimos completar el registro. Verifica los datos o intenta con otro correo.',
        ),
      );
    } finally {
      this.submitting.set(false);
    }
  }

  protected async sendResetPassword() {
    const email = this.loginForm.controls.email.value.trim();

    if (!email) {
      this.showToast('info', 'Escribe tu correo y luego pulsa "Olvidé mi contraseña".');
      return;
    }

    this.submitting.set(true);

    try {
      await this.authService.sendPasswordReset(email);
      this.showToast('success', 'Te enviamos un enlace para restablecer tu contraseña.');
    } catch (error) {
      this.showToast(
        'error',
        this.toMessage(
          error,
          'No pudimos enviar el correo de recuperación. Revisa el email e inténtalo otra vez.',
        ),
      );
    } finally {
      this.submitting.set(false);
    }
  }

  private async loadCatalogs() {
    if (this.loadingCatalogs() || (this.customers().length > 0 && this.roles().length > 0)) {
      return;
    }

    this.loadingCatalogs.set(true);

    try {
      const [customersSnapshot, rolesSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'customers'), where('active', '==', true))),
        getDocs(query(collection(db, 'roles'), where('active', '==', true))),
      ]);

      this.customers.set(
        customersSnapshot.docs
          .map((document) => {
            const data = document.data() as Partial<DirectoryOption>;

            return {
              id: document.id,
              uid: data.uid ?? document.id,
              name: data.name ?? 'Unidad sin nombre',
            };
          })
          .sort((left, right) => left.name.localeCompare(right.name)),
      );

      this.roles.set(
        rolesSnapshot.docs
          .map((document) => {
            const data = document.data() as Partial<DirectoryOption>;

            return {
              id: document.id,
              uid: data.uid ?? document.id,
              name: data.name ?? 'Rol sin nombre',
            };
          })
          .sort((left, right) => left.name.localeCompare(right.name)),
      );
    } catch (error) {
      this.showToast(
        'error',
        this.toMessage(
          error,
          'No pudimos cargar los catálogos de customers y roles para el registro.',
        ),
      );
    } finally {
      this.loadingCatalogs.set(false);
    }
  }

  protected dismissToast() {
    this.clearToast();
  }

  private requiredFieldsMessage() {
    const missingFields: string[] = [];
    const controls = this.registerForm.controls;

    if (controls.name.invalid) missingFields.push('nombre completo');
    if (controls.email.invalid) missingFields.push('correo electrónico');
    if (controls.phone.invalid) missingFields.push('teléfono');
    if (controls.address.invalid) missingFields.push('dirección');
    if (controls.shift.invalid) missingFields.push('turno');
    if (controls.password.invalid) missingFields.push('contraseña');
    if (controls.confirmPassword.invalid) missingFields.push('confirmar contraseña');
    if (controls.customerId.invalid) missingFields.push('unidad de atención');
    if (controls.roleId.invalid) missingFields.push('puesto asignado');

    return `Completa los campos obligatorios: ${missingFields.join(', ')}.`;
  }

  private showToast(tone: ToastTone, text: string) {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }

    this.toast.set({ tone, text });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4500);
  }

  private clearToast() {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    this.toast.set(null);
  }

  private toMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message.trim()) {
      return error.message;
    }

    return fallback;
  }
}
