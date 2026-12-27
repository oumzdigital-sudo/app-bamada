import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let isEs = true;
    try {
      isEs = window.localStorage.getItem('app_mode') !== 'bamako';
    } catch {
      isEs = true;
    }
    let message = isEs
      ? 'Ocurrió un error inesperado. Pulsa recargar para continuar.'
      : 'Une erreur inattendue est survenue.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error?.includes('permission') || parsed.error?.includes('PERMISSION_DENIED')) {
        message = isEs
          ? 'Permiso denegado o sesión caducada. Recarga e inténtalo de nuevo.'
          : 'Accès refusé. Vérifie ta connexion ou reconnecte-toi.';
      } else if (parsed.error) {
        message = parsed.error;
      }
    } catch {
      if (error.message) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Bamada boundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      let isEs = false;
      try {
        isEs = window.localStorage.getItem('app_mode') === 'espana';
      } catch {
        isEs = false;
      }
      return (
        <div className="flex h-[100dvh] w-full items-center justify-center bg-neutral-950 p-6">
          <div className="w-full max-w-[390px] rounded-3xl bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <h1 className="mt-5 text-2xl font-extrabold text-neutral-950">
              {isEs ? 'Problema técnico' : 'Petit souci technique'}
            </h1>
            <p className="mt-2 text-base text-neutral-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-bold text-white transition-transform active:scale-[0.98]"
            >
              <RotateCcw className="h-5 w-5" />
              {isEs ? 'Recargar Bamada' : 'Recharger Bamada'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
