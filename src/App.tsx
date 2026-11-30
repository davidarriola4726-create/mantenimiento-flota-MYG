import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  subscribeVehiculos,
  subscribeServicios,
  subscribeCombustible,
  subscribeRepuestos,
  subscribeUsuarios,
  subscribeHojasTrabajo,
  subscribeCorrelativoHistorial,
  subscribeHojasCampoHC,
  subscribePagosManoObra,
  subscribeComprasRepuestos,
  inicializarDatosPredeterminados,
} from './services/firestoreService';
import {
  Vehiculo,
  Servicio,
  RegistroCombustible,
  RepuestoCatalogo,
  Usuario,
  HojaTrabajo,
  CorrelativoHistorial,
  HojaCampoManual,
  PagoManoObra,
  CompraRepuesto,
} from './types';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { VehiculosView } from './components/VehiculosView';
import { ControlMantenimientosView } from './components/ControlMantenimientosView';
import { AlertasView } from './components/AlertasView';
import { CalendarioView } from './components/CalendarioView';
import { CombustibleView } from './components/CombustibleView';
import { RepuestosView } from './components/RepuestosView';
import { HojaTrabajoView } from './components/HojaTrabajoView';
import { HojaCampoManualView } from './components/HojaCampoManualView';
import { PagoManoObraView } from './components/PagoManoObraView';
import { CompraRepuestosView } from './components/CompraRepuestosView';
import { InformesPagosView } from './components/InformesPagosView';
import { InformeGeneralView } from './components/InformeGeneralView';
import { InformesView } from './components/InformesView';
import { UsuariosView } from './components/UsuariosView';
import { LoginModal } from './components/LoginModal';
import { CambiarPasswordModal } from './components/CambiarPasswordModal';
import { VercelModal } from './components/VercelModal';
import { calcularAlertaVehiculo } from './utils/alertUtils';
import {
  reproducirSaludoAudio,
  reproducirSaludoVoz,
  isAudioSaludoEnabled,
  setAudioSaludoEnabled,
} from './utils/voiceUtils';

export default function App() {
  // Referencia al elemento HTML5 Audio
  const audioGreetingRef = useRef<HTMLAudioElement | null>(null);

  // Estados de datos sincronizados en tiempo real
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [combustibles, setCombustibles] = useState<RegistroCombustible[]>([]);
  const [repuestos, setRepuestos] = useState<RepuestoCatalogo[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [hojasTrabajo, setHojasTrabajo] = useState<HojaTrabajo[]>([]);
  const [historialCorrelativo, setHistorialCorrelativo] = useState<CorrelativoHistorial[]>([]);
  const [hojasCampoHC, setHojasCampoHC] = useState<HojaCampoManual[]>([]);
  const [pagosManoObra, setPagosManoObra] = useState<PagoManoObra[]>([]);
  const [comprasRepuestos, setComprasRepuestos] = useState<CompraRepuesto[]>([]);

  // Control de audio y voz
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => isAudioSaludoEnabled());

  // Estado de sesión de usuario
  const [currentUser, setCurrentUser] = useState<Usuario | null>(() => {
    const saved = localStorage.getItem('myg_user_session');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  // Pestaña activa
  const [activeTab, setActiveTab] = useState<string>('vehiculos');

  // Modales
  const [cambiarPasswordAbierto, setCambiarPasswordAbierto] = useState(false);
  const [vercelModalAbierto, setVercelModalAbierto] = useState(false);

  // Reproducir saludo automático de audio una sola vez al cargar la pantalla principal
  useEffect(() => {
    if (currentUser && audioEnabled) {
      // Intentar reproducción inmediata
      const timer = setTimeout(() => {
        reproducirSaludoAudio(audioGreetingRef.current, false, currentUser.nombre);
      }, 400);

      // Manejo del bloqueo de autoplay en navegadores (reproducir al primer clic / toque del usuario)
      const handlePrimerInteract = () => {
        reproducirSaludoAudio(audioGreetingRef.current, false, currentUser.nombre);
        window.removeEventListener('click', handlePrimerInteract);
        window.removeEventListener('keydown', handlePrimerInteract);
        window.removeEventListener('touchstart', handlePrimerInteract);
      };

      window.addEventListener('click', handlePrimerInteract, { once: true });
      window.addEventListener('keydown', handlePrimerInteract, { once: true });
      window.addEventListener('touchstart', handlePrimerInteract, { once: true });

      return () => {
        clearTimeout(timer);
        window.removeEventListener('click', handlePrimerInteract);
        window.removeEventListener('keydown', handlePrimerInteract);
        window.removeEventListener('touchstart', handlePrimerInteract);
      };
    }
  }, [currentUser, audioEnabled]);

  const handleToggleAudio = () => {
    const nuevoEstado = !audioEnabled;
    setAudioEnabled(nuevoEstado);
    setAudioSaludoEnabled(nuevoEstado);
    if (nuevoEstado) {
      reproducirSaludoAudio(audioGreetingRef.current, true, currentUser?.nombre);
    }
  };

  const handlePlayGreeting = () => {
    reproducirSaludoAudio(audioGreetingRef.current, true, currentUser?.nombre);
  };

  // Inicialización y suscripciones Firestore en tiempo real
  useEffect(() => {
    // Inicializar datos base si está vacío
    inicializarDatosPredeterminados();

    // 1. Vehículos
    const unsubVehiculos = subscribeVehiculos((data) => {
      setVehiculos(data);
    });

    // 2. Servicios
    const unsubServicios = subscribeServicios((data) => {
      setServicios(data);
    });

    // 3. Combustibles
    const unsubCombustible = subscribeCombustible((data) => {
      setCombustibles(data);
    });

    // 4. Repuestos
    const unsubRepuestos = subscribeRepuestos((data) => {
      setRepuestos(data);
    });

    // 5. Usuarios
    const unsubUsuarios = subscribeUsuarios((data) => {
      setUsuarios(data);
      // Actualizar sesión actual si el usuario cambió en Firestore
      const saved = localStorage.getItem('myg_user_session');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const updated = data.find((u) => u.numeroUsuario === parsed.numeroUsuario);
          if (updated) {
            setCurrentUser(updated);
            localStorage.setItem('myg_user_session', JSON.stringify(updated));
          }
        } catch {
          // ignore
        }
      }
    });

    // 6. Hojas de Trabajo
    const unsubHojas = subscribeHojasTrabajo((data) => {
      setHojasTrabajo(data);
    });

    // 6B. Historial inmutable de cambios de correlativo
    const unsubCorrelativoHist = subscribeCorrelativoHistorial((data) => {
      setHistorialCorrelativo(data);
    });

    // 7. Hojas de Campo Imprimibles (HC-0001)
    const unsubHojasHC = subscribeHojasCampoHC((data) => {
      setHojasCampoHC(data);
    });

    // 8. Pagos de Mano de Obra (PM-0001)
    const unsubPagosPM = subscribePagosManoObra((data) => {
      setPagosManoObra(data);
    });

    // 9. Compras de Repuestos (PR-0001)
    const unsubComprasPR = subscribeComprasRepuestos((data) => {
      setComprasRepuestos(data);
    });

    return () => {
      unsubVehiculos();
      unsubServicios();
      unsubCombustible();
      unsubRepuestos();
      unsubUsuarios();
      unsubHojas();
      unsubCorrelativoHist();
      unsubHojasHC();
      unsubPagosPM();
      unsubComprasPR();
    };
  }, []);

  // Manejo de inicio y cierre de sesión
  const handleLogin = (user: Usuario) => {
    setCurrentUser(user);
    localStorage.setItem('myg_user_session', JSON.stringify(user));
    // Saludo de audio inmediato tras iniciar sesión
    setTimeout(() => {
      reproducirSaludoAudio(audioGreetingRef.current, true, user.nombre);
    }, 350);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('myg_user_session');
  };

  const handlePasswordChanged = (newPass: string) => {
    if (currentUser) {
      const updated = { ...currentUser, password: newPass };
      setCurrentUser(updated);
      localStorage.setItem('myg_user_session', JSON.stringify(updated));
    }
  };

  // Contadores de alertas para badges
  const contadoresAlertas = useMemo(() => {
    let verdes = 0, amarillos = 0, rojos = 0;
    vehiculos.forEach((v) => {
      const al = calcularAlertaVehiculo(v);
      if (al.estado === 'verde') verdes++;
      else if (al.estado === 'amarillo') amarillos++;
      else if (al.estado === 'rojo') rojos++;
    });
    return { verdes, amarillos, rojos, total: vehiculos.length };
  }, [vehiculos]);

  // Transiciones rápidas entre vistas
  const handleProgramarServicio = (placa: string) => {
    setActiveTab('control_mantenimientos');
  };

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Barra de Encabezado */}
      <Header
        currentUser={currentUser}
        contadoresAlertas={contadoresAlertas}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onPlayGreeting={handlePlayGreeting}
        onOpenCambiarPassword={() => setCambiarPasswordAbierto(true)}
        onOpenVercelModal={() => setVercelModalAbierto(true)}
        onLogout={handleLogout}
        onSelectTab={setActiveTab}
      />

      {/* Barra de Navegación */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        badgeAlertasCount={contadoresAlertas.rojos + contadoresAlertas.amarillos}
      />

      {/* Contenido Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 pb-20 md:pb-8">
        {activeTab === 'vehiculos' && (
          <VehiculosView
            vehiculos={vehiculos}
            servicios={servicios}
            combustibles={combustibles}
            currentUser={currentUser}
            onCrearServicioParaPlaca={(placa) => {
              setActiveTab('control_mantenimientos');
            }}
            onCrearHojaCampoParaPlaca={handleProgramarServicio}
          />
        )}

        {activeTab === 'control_mantenimientos' && (
          <ControlMantenimientosView
            vehiculos={vehiculos}
            servicios={servicios}
            repuestosCatalogo={repuestos}
            currentUser={currentUser}
            onSeleccionarPlaca={(placa) => {
              // Si se requiere ver la ficha del vehiculo
              setActiveTab('vehiculos');
            }}
          />
        )}

        {activeTab === 'alertas' && (
          <AlertasView
            vehiculos={vehiculos}
            onProgramarServicio={handleProgramarServicio}
          />
        )}

        {activeTab === 'calendario' && (
          <CalendarioView
            vehiculos={vehiculos}
            servicios={servicios}
            repuestosCatalogo={repuestos}
            onProgramarServicio={handleProgramarServicio}
            onVerVehiculo={(placa) => {
              setActiveTab('vehiculos');
            }}
          />
        )}

        {activeTab === 'combustible' && (
          <CombustibleView
            combustibles={combustibles}
            vehiculos={vehiculos}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'repuestos' && (
          <RepuestosView
            repuestos={repuestos}
            servicios={servicios}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'hoja_campo' && (
          <HojaTrabajoView
            hojas={hojasTrabajo}
            historialCorrelativo={historialCorrelativo}
            vehiculos={vehiculos}
            repuestosCatalogo={repuestos}
            currentUser={currentUser}
            onVerVehiculo={() => setActiveTab('vehiculos')}
          />
        )}

        {activeTab === 'hoja_campo_manual' && (
          <HojaCampoManualView
            hojas={hojasCampoHC}
            vehiculos={vehiculos}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'pago_mano_obra' && (
          <PagoManoObraView
            pagos={pagosManoObra}
            vehiculos={vehiculos}
            hojasCampoHC={hojasCampoHC}
            currentUser={currentUser}
            onIrAInformes={() => setActiveTab('informes_pagos')}
          />
        )}

        {activeTab === 'compra_repuestos' && (
          <CompraRepuestosView
            compras={comprasRepuestos}
            vehiculos={vehiculos}
            repuestosCatalogo={repuestos}
            currentUser={currentUser}
            onIrAInformes={() => setActiveTab('informes_pagos')}
          />
        )}

        {activeTab === 'informes_pagos' && (
          <InformesPagosView
            pagosManoObra={pagosManoObra}
            comprasRepuestos={comprasRepuestos}
            vehiculos={vehiculos}
          />
        )}

        {activeTab === 'informe_general' && (
          <InformeGeneralView
            comprasRepuestos={comprasRepuestos}
            pagosManoObra={pagosManoObra}
            vehiculos={vehiculos}
          />
        )}

        {activeTab === 'informes' && (
          <InformesView
            vehiculos={vehiculos}
            servicios={servicios}
            combustibles={combustibles}
            hojasTrabajo={hojasTrabajo}
          />
        )}

        {activeTab === 'usuarios' && currentUser && (
          <UsuariosView
            usuarios={usuarios}
            currentUser={currentUser}
            onOpenCambiarPassword={() => setCambiarPasswordAbierto(true)}
          />
        )}
      </main>

      {/* Pie de Página Oficial */}
      <footer className="mt-12 border-t border-slate-200 bg-white py-6 sm:py-8 px-4 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo_myg.png"
              alt="Logo Sistema de Control de Vehículos MYG"
              className="h-14 sm:h-16 w-auto max-w-[160px] object-contain rounded-xl border border-slate-200 shadow-sm p-1 bg-white"
              referrerPolicy="no-referrer"
            />
            <div>
              <p className="font-bold text-slate-800 text-sm sm:text-base">Sistema de Control de Vehículos MYG</p>
              <p className="text-[11px] text-slate-500">Gestión Integral de Mantenimiento y Control de Flota</p>
            </div>
          </div>
          <div className="text-center sm:text-right text-[11px]">
            <p className="font-semibold text-slate-700">Sistema de Control de Vehículos MYG • Todos los derechos reservados</p>
            <p className="text-slate-400">Sincronización en la Nube con Firebase Firestore</p>
          </div>
        </div>
      </footer>

      {/* Modal de Inicio de Sesión si no hay sesión activa */}
      <LoginModal
        isOpen={!currentUser}
        usuarios={usuarios}
        onLogin={handleLogin}
      />

      {/* Modal para Cambiar Contraseña */}
      {currentUser && (
        <CambiarPasswordModal
          isOpen={cambiarPasswordAbierto}
          usuario={currentUser}
          onClose={() => setCambiarPasswordAbierto(false)}
          onSuccess={handlePasswordChanged}
        />
      )}

      {/* Modal de Despliegue en Vercel */}
      <VercelModal
        isOpen={vercelModalAbierto}
        onClose={() => setVercelModalAbierto(false)}
      />

      {/* Elemento HTML5 Audio para reproducción de saludo de audio real sin controles visibles */}
      <audio
        ref={audioGreetingRef}
        id="audio-saludo-myg"
        src="https://drive.google.com/uc?export=download&id=1nKXmo6vWO967u2k6jeCjdWM617eH1xBP"
        preload="auto"
        className="hidden"
        aria-hidden="true"
      />
    </div>
  );
}
