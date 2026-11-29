import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Download,
  Filter,
  RotateCcw,
  ShoppingCart,
  Wrench,
  Clock,
  CheckCircle2,
  Banknote,
  CreditCard,
  X,
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import {
  CompraRepuesto,
  PagoManoObra,
  Vehiculo,
  FormaPagoDetalle,
} from '../types';
import {
  updateCompraRepuesto,
  updatePagoManoObra,
} from '../services/firestoreService';
import { formatQuetzales } from '../utils/alertUtils';

interface InformeGeneralViewProps {
  comprasRepuestos: CompraRepuesto[];
  pagosManoObra: PagoManoObra[];
  vehiculos: Vehiculo[];
}

export const InformeGeneralView: React.FC<InformeGeneralViewProps> = ({
  comprasRepuestos,
  pagosManoObra,
  vehiculos,
}) => {
  const hoyStr = new Date().toISOString().split('T')[0];

  // Filtros disponibles
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroPlaca, setFiltroPlaca] = useState('TODAS');
  const [filtroPilotoRuta, setFiltroPilotoRuta] = useState('');
  const [filtroProveedorMarca, setFiltroProveedorMarca] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'pendiente' | 'pagado'>('todos');
  const [filtroFormaPago, setFiltroFormaPago] = useState<'todas' | 'efectivo' | 'transaccion'>('todas');

  const [generandoPDF, setGenerandoPDF] = useState(false);

  // Modal para marcar registro a crédito como pagado (moviéndolo automáticamente a pagados)
  const [pagoModalPR, setPagoModalPR] = useState<CompraRepuesto | null>(null);
  const [pagoModalPM, setPagoModalPM] = useState<PagoManoObra | null>(null);
  const [modalFormaPago, setModalFormaPago] = useState<FormaPagoDetalle>('Efectivo');
  const [modalVoucher, setModalVoucher] = useState('');
  const [modalFechaPago, setModalFechaPago] = useState(hoyStr);
  const [guardandoPago, setGuardandoPago] = useState(false);

  // Opciones dinámicas de placas y proveedores/marcas
  const placasDisponibles = useMemo(() => {
    const set = new Set<string>();
    vehiculos.forEach((v) => v.placa && set.add(v.placa.toUpperCase()));
    comprasRepuestos.forEach((c) => c.placa && set.add(c.placa.toUpperCase()));
    pagosManoObra.forEach((p) => p.placa && set.add(p.placa.toUpperCase()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vehiculos, comprasRepuestos, pagosManoObra]);

  const proveedoresDisponibles = useMemo(() => {
    const set = new Set<string>();
    comprasRepuestos.forEach((c) => {
      if (c.marcaProveedor && c.marcaProveedor.trim()) {
        set.add(c.marcaProveedor.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [comprasRepuestos]);

  const limpiarFiltros = () => {
    setFechaDesde('');
    setFechaHasta('');
    setFiltroPlaca('TODAS');
    setFiltroPilotoRuta('');
    setFiltroProveedorMarca('TODOS');
    setFiltroEstado('todos');
    setFiltroFormaPago('todas');
  };

  // Determinar forma de pago efectiva de un registro pagado
  const obtenerFormaPagoPR = (c: CompraRepuesto): FormaPagoDetalle => {
    if (c.formaPago) return c.formaPago;
    if (c.estadoPago === 'Efectivo') return 'Efectivo';
    return 'Transacción bancaria';
  };

  const obtenerFormaPagoPM = (p: PagoManoObra): FormaPagoDetalle => {
    if (p.formaPago) return p.formaPago;
    if (p.estadoPago === 'Efectivo') return 'Efectivo';
    return 'Transacción bancaria';
  };

  // Filtrado de COMPRAS DE REPUESTOS
  const repuestosFiltrados = useMemo(() => {
    const prQ = filtroPilotoRuta.trim().toLowerCase();
    return comprasRepuestos.filter((c) => {
      if (fechaDesde && c.fecha && c.fecha < fechaDesde) return false;
      if (fechaHasta && c.fecha && c.fecha > fechaHasta) return false;
      if (filtroPlaca !== 'TODAS' && (c.placa || '').toUpperCase() !== filtroPlaca) return false;
      if (
        filtroProveedorMarca !== 'TODOS' &&
        (c.marcaProveedor || '').trim().toLowerCase() !== filtroProveedorMarca.toLowerCase()
      ) {
        return false;
      }
      if (prQ) {
        const veh = vehiculos.find((v) => v.placa.toUpperCase() === (c.placa || '').toUpperCase());
        const pilotoVeh = (veh?.piloto || '').toLowerCase();
        const ruta = (c.numeroRuta || '').toLowerCase();
        if (!ruta.includes(prQ) && !pilotoVeh.includes(prQ)) return false;
      }
      const esPendiente = c.estadoPago === 'Al crédito';
      if (filtroEstado === 'pendiente' && !esPendiente) return false;
      if (filtroEstado === 'pagado' && esPendiente) return false;

      if (filtroFormaPago !== 'todas') {
        if (esPendiente) return false;
        const fp = obtenerFormaPagoPR(c);
        if (filtroFormaPago === 'efectivo' && fp !== 'Efectivo') return false;
        if (filtroFormaPago === 'transaccion' && fp !== 'Transacción bancaria') return false;
      }
      return true;
    });
  }, [
    comprasRepuestos,
    vehiculos,
    fechaDesde,
    fechaHasta,
    filtroPlaca,
    filtroPilotoRuta,
    filtroProveedorMarca,
    filtroEstado,
    filtroFormaPago,
  ]);

  // Filtrado de PAGOS DE MANO DE OBRA
  const manoObraFiltrada = useMemo(() => {
    const prQ = filtroPilotoRuta.trim().toLowerCase();
    return pagosManoObra.filter((p) => {
      // Si se filtró específicamente por un proveedor/marca de repuestos, mano de obra no pertenece a ese proveedor
      if (filtroProveedorMarca !== 'TODOS') return false;
      if (fechaDesde && p.fecha && p.fecha < fechaDesde) return false;
      if (fechaHasta && p.fecha && p.fecha > fechaHasta) return false;
      if (filtroPlaca !== 'TODAS' && (p.placa || '').toUpperCase() !== filtroPlaca) return false;
      if (prQ) {
        const veh = vehiculos.find((v) => v.placa.toUpperCase() === (p.placa || '').toUpperCase());
        const pilotoText = (p.piloto || veh?.piloto || '').toLowerCase();
        const ruta = (p.numeroRuta || '').toLowerCase();
        if (!pilotoText.includes(prQ) && !ruta.includes(prQ)) return false;
      }
      const esPendiente = p.estadoPago === 'Al crédito';
      if (filtroEstado === 'pendiente' && !esPendiente) return false;
      if (filtroEstado === 'pagado' && esPendiente) return false;

      if (filtroFormaPago !== 'todas') {
        if (esPendiente) return false;
        const fp = obtenerFormaPagoPM(p);
        if (filtroFormaPago === 'efectivo' && fp !== 'Efectivo') return false;
        if (filtroFormaPago === 'transaccion' && fp !== 'Transacción bancaria') return false;
      }
      return true;
    });
  }, [
    pagosManoObra,
    vehiculos,
    fechaDesde,
    fechaHasta,
    filtroPlaca,
    filtroPilotoRuta,
    filtroProveedorMarca,
    filtroEstado,
    filtroFormaPago,
  ]);

  // SECCIÓN 1: Repuestos desglosados en 1.1 y 1.2
  const repuestosPendientes = useMemo(
    () => repuestosFiltrados.filter((c) => c.estadoPago === 'Al crédito'),
    [repuestosFiltrados]
  );

  const repuestosPagados = useMemo(
    () => repuestosFiltrados.filter((c) => c.estadoPago === 'Pagado' || c.estadoPago === 'Efectivo'),
    [repuestosFiltrados]
  );

  const totalCreditoRepuestos = useMemo(
    () => repuestosPendientes.reduce((acc, c) => acc + (Number(c.monto) || 0), 0),
    [repuestosPendientes]
  );

  const totalEfectivoRepuestos = useMemo(
    () =>
      repuestosPagados
        .filter((c) => obtenerFormaPagoPR(c) === 'Efectivo')
        .reduce((acc, c) => acc + (Number(c.monto) || 0), 0),
    [repuestosPagados]
  );

  const totalTransaccionRepuestos = useMemo(
    () =>
      repuestosPagados
        .filter((c) => obtenerFormaPagoPR(c) === 'Transacción bancaria')
        .reduce((acc, c) => acc + (Number(c.monto) || 0), 0),
    [repuestosPagados]
  );

  // SECCIÓN 2: Mano de Obra desglosada en 2.1 y 2.2 (Efectivo / Transacción)
  const manoObraPendiente = useMemo(
    () => manoObraFiltrada.filter((p) => p.estadoPago === 'Al crédito'),
    [manoObraFiltrada]
  );

  const manoObraEfectivo = useMemo(
    () =>
      manoObraFiltrada.filter(
        (p) =>
          (p.estadoPago === 'Pagado' || p.estadoPago === 'Efectivo') &&
          obtenerFormaPagoPM(p) === 'Efectivo'
      ),
    [manoObraFiltrada]
  );

  const manoObraTransaccion = useMemo(
    () =>
      manoObraFiltrada.filter(
        (p) =>
          (p.estadoPago === 'Pagado' || p.estadoPago === 'Efectivo') &&
          obtenerFormaPagoPM(p) === 'Transacción bancaria'
      ),
    [manoObraFiltrada]
  );

  const totalCreditoManoObra = useMemo(
    () => manoObraPendiente.reduce((acc, p) => acc + (Number(p.monto) || 0), 0),
    [manoObraPendiente]
  );

  const totalEfectivoManoObra = useMemo(
    () => manoObraEfectivo.reduce((acc, p) => acc + (Number(p.monto) || 0), 0),
    [manoObraEfectivo]
  );

  const totalTransaccionManoObra = useMemo(
    () => manoObraTransaccion.reduce((acc, p) => acc + (Number(p.monto) || 0), 0),
    [manoObraTransaccion]
  );

  // RESUMEN GENERAL
  const resumenGeneral = useMemo(() => {
    const totalCreditoPendiente = totalCreditoRepuestos + totalCreditoManoObra;
    const totalPagadoEfectivo = totalEfectivoRepuestos + totalEfectivoManoObra;
    const totalPagadoTransaccion = totalTransaccionRepuestos + totalTransaccionManoObra;
    const granTotal = totalCreditoPendiente + totalPagadoEfectivo + totalPagadoTransaccion;
    return {
      totalCreditoPendiente,
      totalPagadoEfectivo,
      totalPagadoTransaccion,
      granTotal,
    };
  }, [
    totalCreditoRepuestos,
    totalCreditoManoObra,
    totalEfectivoRepuestos,
    totalEfectivoManoObra,
    totalTransaccionRepuestos,
    totalTransaccionManoObra,
  ]);

  // Abrir modal para liquidar crédito -> mueve automáticamente de pendiente a pagado
  const abrirLiquidarPR = (c: CompraRepuesto) => {
    setPagoModalPR(c);
    setPagoModalPM(null);
    setModalFormaPago('Efectivo');
    setModalVoucher(c.voucher || '');
    setModalFechaPago(hoyStr);
  };

  const abrirLiquidarPM = (p: PagoManoObra) => {
    setPagoModalPM(p);
    setPagoModalPR(null);
    setModalFormaPago('Efectivo');
    setModalVoucher(p.voucher || '');
    setModalFechaPago(hoyStr);
  };

  const confirmarLiquidacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardandoPago(true);
    try {
      if (pagoModalPR) {
        await updateCompraRepuesto({
          ...pagoModalPR,
          estadoPago: 'Pagado',
          formaPago: modalFormaPago,
          fueCredito: true,
          voucher: modalVoucher.trim(),
          fechaPagoCancelado: modalFechaPago || hoyStr,
        });
        setPagoModalPR(null);
      } else if (pagoModalPM) {
        await updatePagoManoObra({
          ...pagoModalPM,
          estadoPago: 'Pagado',
          formaPago: modalFormaPago,
          fueCredito: true,
          voucher: modalVoucher.trim(),
          fechaPagoCancelado: modalFechaPago || hoyStr,
        });
        setPagoModalPM(null);
      }
    } catch (err) {
      console.error('Error al marcar crédito como pagado:', err);
    } finally {
      setGuardandoPago(false);
    }
  };

  // Descargar PDF del Informe General completo
  const handleDescargarPDF = async () => {
    if (generandoPDF) return;
    setGenerandoPDF(true);
    const nombreArchivo = `Informe_General_MYG_${hoyStr}.pdf`;

    try {
      const elemento = document.getElementById('formato-impresion-informe-general');
      if (!elemento) throw new Error('No se encontró el Informe General.');

      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const canvas = await html2canvas(elemento, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById('formato-impresion-informe-general');
          if (clonedEl) {
            clonedEl.style.width = '1120px';
            clonedEl.style.maxWidth = '1120px';
            clonedEl.style.borderRadius = '0';
            clonedEl.style.border = 'none';
            clonedEl.style.boxShadow = 'none';
            clonedEl.style.padding = '16px';
          }
          clonedDoc.querySelectorAll('.no-pdf-export').forEach((el) => {
            (el as HTMLElement).style.display = 'none';
          });
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const contentWidthMm = pageWidth - margin * 2;
      const contentHeightMm = pageHeight - margin * 2;
      const totalImgHeightMm = (canvas.height * contentWidthMm) / canvas.width;

      if (totalImgHeightMm <= contentHeightMm) {
        const imgData = canvas.toDataURL('image/png');
        pdf.addImage(imgData, 'PNG', margin, margin, contentWidthMm, totalImgHeightMm, undefined, 'FAST');
      } else {
        const pxPerMm = canvas.width / contentWidthMm;
        const pageSliceHeightPx = Math.floor(contentHeightMm * pxPerMm);
        let offsetY = 0;
        let pageIndex = 0;

        while (offsetY < canvas.height) {
          const sliceHeight = Math.min(pageSliceHeightPx, canvas.height - offsetY);
          const pageCanvas = document.createElement('canvas');
          pageCanvas.width = canvas.width;
          pageCanvas.height = sliceHeight;
          const ctx = pageCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            ctx.drawImage(
              canvas,
              0,
              offsetY,
              canvas.width,
              sliceHeight,
              0,
              0,
              canvas.width,
              sliceHeight
            );
          }
          const sliceImgData = pageCanvas.toDataURL('image/png');
          const sliceHeightMm = (sliceHeight * contentWidthMm) / canvas.width;
          if (pageIndex > 0) pdf.addPage();
          pdf.addImage(sliceImgData, 'PNG', margin, margin, contentWidthMm, sliceHeightMm, undefined, 'FAST');
          offsetY += sliceHeight;
          pageIndex++;
        }
      }

      pdf.save(nombreArchivo);
    } catch (err) {
      console.error('Error al generar PDF del Informe General:', err);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.text('SISTEMA MYG - INFORME GENERAL', 14, 16);
      pdf.setFontSize(10);
      pdf.text(`Total Credito Pendiente: ${formatQuetzales(resumenGeneral.totalCreditoPendiente)}`, 14, 28);
      pdf.text(`Total Pagado en Efectivo: ${formatQuetzales(resumenGeneral.totalPagadoEfectivo)}`, 14, 35);
      pdf.text(`Total Pagado por Transaccion: ${formatQuetzales(resumenGeneral.totalPagadoTransaccion)}`, 14, 42);
      pdf.text(`Gran Total del Periodo: ${formatQuetzales(resumenGeneral.granTotal)}`, 14, 50);
      pdf.save(nombreArchivo);
    } finally {
      setGenerandoPDF(false);
    }
  };

  // Exportar CSV con todo el desglose completo
  const handleExportarCSV = () => {
    const rows: string[][] = [
      ['SISTEMA DE CONTROL DE VEHÍCULOS MYG - INFORME GENERAL'],
      [`Generado: ${new Date().toLocaleString('es-GT')}`],
      [''],
      ['SECCIÓN 1 — COMPRAS DE REPUESTOS'],
      ['1.1 CRÉDITO — Pendiente de Pago'],
      ['Correlativo', 'Fecha', 'Descripción del repuesto', 'Cantidad', 'Costo Unitario (Q)', 'Subtotal (Q)', 'Proveedor / Marca', 'Vehículo / Placa', 'Nº de Ruta', 'Fecha próximo pago', 'Estado'],
    ];

    repuestosPendientes.forEach((c) => {
      rows.push([
        c.correlativo,
        c.fecha || '',
        `"${c.nombreRepuesto || ''}"`,
        c.cantidad !== undefined ? String(c.cantidad) : '',
        c.costoUnitario !== undefined ? String(c.costoUnitario) : '',
        String(c.monto || 0),
        `"${c.marcaProveedor || ''}"`,
        `"${c.placa}${c.modeloVehiculo ? ` - ${c.modeloVehiculo}` : ''}"`,
        c.numeroRuta || '',
        c.fechaProximoPago || '',
        'Crédito Pendiente',
      ]);
    });
    rows.push(['Total crédito pendiente de repuestos', '', '', '', '', String(totalCreditoRepuestos)]);
    rows.push(['']);
    rows.push(['1.2 CRÉDITO — Ya Pagado']);
    rows.push(['Correlativo', 'Fecha de compra', 'Fecha de pago', 'Descripción del repuesto', 'Cantidad', 'Subtotal (Q)', 'Proveedor / Marca', 'Vehículo / Placa', 'Nº de Ruta', 'Forma de pago', 'Número de Voucher']);

    repuestosPagados.forEach((c) => {
      rows.push([
        c.correlativo,
        c.fecha || '',
        c.fechaPagoCancelado || c.fecha || '',
        `"${c.nombreRepuesto || ''}"`,
        c.cantidad !== undefined ? String(c.cantidad) : '',
        String(c.monto || 0),
        `"${c.marcaProveedor || ''}"`,
        `"${c.placa}${c.modeloVehiculo ? ` - ${c.modeloVehiculo}` : ''}"`,
        c.numeroRuta || '',
        obtenerFormaPagoPR(c),
        c.voucher || '',
      ]);
    });
    rows.push(['Total pagado en efectivo (Repuestos)', '', '', '', '', String(totalEfectivoRepuestos)]);
    rows.push(['Total pagado por transacción bancaria (Repuestos)', '', '', '', '', String(totalTransaccionRepuestos)]);
    rows.push(['']);
    rows.push(['SECCIÓN 2 — REGISTRO DE PAGOS DE MANO DE OBRA']);
    rows.push(['2.1 CRÉDITO — Pendiente de Pago']);
    rows.push(['Correlativo', 'Fecha', 'Trabajo realizado', 'Tiempo estimado', 'Costo total (Q)', 'Vehículo / Placa', 'Piloto', 'Nº de Ruta', 'Fecha próximo pago', 'Observaciones']);

    manoObraPendiente.forEach((p) => {
      rows.push([
        p.correlativo,
        p.fecha || '',
        `"${p.trabajoRealizado || p.tipoMantenimiento || ''}"`,
        p.tiempoEstimado || '',
        String(p.monto || 0),
        `"${p.placa}${p.modeloVehiculo ? ` - ${p.modeloVehiculo}` : ''}"`,
        p.piloto || '',
        p.numeroRuta || '',
        p.fechaProximoPago || '',
        `"${p.observaciones || ''}"`,
      ]);
    });
    rows.push(['Total crédito pendiente de mano de obra', '', '', '', String(totalCreditoManoObra)]);
    rows.push(['']);
    rows.push(['2.2 PAGOS REALIZADOS — Pagado en Efectivo']);
    rows.push(['Correlativo', 'Fecha del servicio', 'Fecha de pago', 'Trabajo realizado', 'Costo total (Q)', 'Vehículo / Placa', 'Piloto', 'Nº de Ruta', 'Número de Voucher']);
    manoObraEfectivo.forEach((p) => {
      rows.push([
        p.correlativo,
        p.fecha || '',
        p.fechaPagoCancelado || p.fecha || '',
        `"${p.trabajoRealizado || p.tipoMantenimiento || ''}"`,
        String(p.monto || 0),
        `"${p.placa}${p.modeloVehiculo ? ` - ${p.modeloVehiculo}` : ''}"`,
        p.piloto || '',
        p.numeroRuta || '',
        p.voucher || '',
      ]);
    });
    rows.push(['Total pagado en efectivo (Mano de Obra)', '', '', '', String(totalEfectivoManoObra)]);
    rows.push(['']);
    rows.push(['2.2 PAGOS REALIZADOS — Pagado por Transacción']);
    rows.push(['Correlativo', 'Fecha del servicio', 'Fecha de pago', 'Trabajo realizado', 'Costo total (Q)', 'Vehículo / Placa', 'Piloto', 'Nº de Ruta', 'Número de Voucher']);
    manoObraTransaccion.forEach((p) => {
      rows.push([
        p.correlativo,
        p.fecha || '',
        p.fechaPagoCancelado || p.fecha || '',
        `"${p.trabajoRealizado || p.tipoMantenimiento || ''}"`,
        String(p.monto || 0),
        `"${p.placa}${p.modeloVehiculo ? ` - ${p.modeloVehiculo}` : ''}"`,
        p.piloto || '',
        p.numeroRuta || '',
        p.voucher || '',
      ]);
    });
    rows.push(['Total pagado por transacción (Mano de Obra)', '', '', '', String(totalTransaccionManoObra)]);
    rows.push(['']);
    rows.push(['RESUMEN GENERAL']);
    rows.push(['Total crédito pendiente (Repuestos + Mano de Obra)', String(resumenGeneral.totalCreditoPendiente)]);
    rows.push(['Total pagado en efectivo (Repuestos + Mano de Obra)', String(resumenGeneral.totalPagadoEfectivo)]);
    rows.push(['Total pagado por transacción (Repuestos + Mano de Obra)', String(resumenGeneral.totalPagadoTransaccion)]);
    rows.push(['Gran Total del periodo', String(resumenGeneral.granTotal)]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Informe_General_MYG_${hoyStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Panel de Filtros y Acciones (Oculto al imprimir) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/logo_myg.png"
              alt="Logo Empresa MYG"
              className="h-14 sm:h-16 w-auto max-w-[160px] object-contain rounded-xl border border-slate-200 bg-white p-1 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Informe General Integrado (Repuestos + Mano de Obra)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Desglose completo en tiempo real de Compras de Repuestos (PR) y Pagos de Mano de Obra (PM) sin agrupar registros.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportarCSV}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>CSV / Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Informe</span>
            </button>

            <button
              type="button"
              onClick={handleDescargarPDF}
              disabled={generandoPDF}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{generandoPDF ? 'Generando PDF...' : 'Descargar PDF'}</span>
            </button>
          </div>
        </div>

        {/* Filtros Disponibles */}
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black text-slate-700 uppercase">
              <Filter className="w-4 h-4 text-blue-600" />
              <span>Filtros Disponibles</span>
            </div>
            <button
              type="button"
              onClick={limpiarFiltros}
              className="text-xs font-bold text-slate-600 hover:text-blue-600 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Fecha desde</label>
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Fecha hasta</label>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Vehículo / Placa</label>
              <select
                value={filtroPlaca}
                onChange={(e) => setFiltroPlaca(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
              >
                <option value="TODAS">Todas las placas</option>
                {placasDisponibles.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Piloto / Ruta</label>
              <input
                type="text"
                value={filtroPilotoRuta}
                onChange={(e) => setFiltroPilotoRuta(e.target.value)}
                placeholder="Buscar piloto o Nº de ruta..."
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Proveedor / Marca</label>
              <select
                value={filtroProveedorMarca}
                onChange={(e) => setFiltroProveedorMarca(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
              >
                <option value="TODOS">Todos los proveedores / marcas</option>
                {proveedoresDisponibles.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Estado</label>
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as 'todos' | 'pendiente' | 'pagado')}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
              >
                <option value="todos">Todos (Pendiente y Pagado)</option>
                <option value="pendiente">Crédito pendiente</option>
                <option value="pagado">Crédito pagado / Pagos realizados</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Forma de pago</label>
              <select
                value={filtroFormaPago}
                onChange={(e) =>
                  setFiltroFormaPago(e.target.value as 'todas' | 'efectivo' | 'transaccion')
                }
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
              >
                <option value="todas">Todas (Efectivo y Transacción)</option>
                <option value="efectivo">Efectivo</option>
                <option value="transaccion">Transacción bancaria</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================
          DOCUMENTO OFICIAL IMPRIMIBLE: INFORME GENERAL
         =================================================================== */}
      <div
        id="formato-impresion-informe-general"
        className="printable-document printable-area bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8 space-y-8 text-slate-900"
      >
        {/* Encabezado Oficial MYG */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-4">
            <img
              src="/logo_myg.png"
              alt="Logo Empresa MYG"
              className="h-16 sm:h-20 w-auto max-w-[180px] object-contain rounded-xl border border-slate-200 bg-white p-1 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 uppercase tracking-tight">
                Sistema de Control de Vehículos MYG
              </h1>
              <p className="text-xs sm:text-sm font-black text-blue-700 uppercase mt-0.5">
                INFORME GENERAL — COMPRAS DE REPUESTOS Y PAGOS DE MANO DE OBRA
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Emitido: {new Date().toLocaleDateString('es-GT')}
                {fechaDesde || fechaHasta
                  ? ` • Periodo: ${fechaDesde || 'Inicio'} al ${fechaHasta || 'Actual'}`
                  : ''}
                {filtroPlaca !== 'TODAS' ? ` • Placa: ${filtroPlaca}` : ''}
                {filtroProveedorMarca !== 'TODOS' ? ` • Proveedor/Marca: ${filtroProveedorMarca}` : ''}
              </p>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-xl px-4 py-2.5 text-right shrink-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-300">
              Gran Total del Periodo
            </span>
            <span className="text-xl font-black">{formatQuetzales(resumenGeneral.granTotal)}</span>
          </div>
        </div>

        {/* =============================================================
            SECCIÓN 1 — COMPRAS DE REPUESTOS
           ============================================================= */}
        <section className="space-y-6">
          <div className="flex items-center gap-2.5 border-b border-slate-300 pb-2">
            <ShoppingCart className="w-5 h-5 text-blue-700" />
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900">
              SECCIÓN 1 — COMPRAS DE REPUESTOS
            </h2>
          </div>

          {/* 1.1 CRÉDITO — Pendiente de Pago */}
          {filtroEstado !== 'pagado' && filtroFormaPago === 'todas' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs sm:text-sm font-black text-amber-900 uppercase">
                    1.1 CRÉDITO — Pendiente de Pago ({repuestosPendientes.length})
                  </h3>
                </div>
                <span className="text-xs font-black text-amber-900">
                  {formatQuetzales(totalCreditoRepuestos)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold uppercase text-[10px]">
                      <th className="py-2 px-2.5">Correlativo</th>
                      <th className="py-2 px-2.5">Fecha</th>
                      <th className="py-2 px-2.5">Descripción del repuesto</th>
                      <th className="py-2 px-2.5 text-center">Cant.</th>
                      <th className="py-2 px-2.5 text-right">Costo Unit.</th>
                      <th className="py-2 px-2.5 text-right">Subtotal</th>
                      <th className="py-2 px-2.5">Proveedor / Marca</th>
                      <th className="py-2 px-2.5">Vehículo / Placa</th>
                      <th className="py-2 px-2.5">Nº de Ruta</th>
                      <th className="py-2 px-2.5">Próx. Pago</th>
                      <th className="py-2 px-2.5">Estado</th>
                      <th className="py-2 px-2.5 text-right print:hidden no-pdf-export">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {repuestosPendientes.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-6 text-center text-slate-400">
                          No hay compras de repuestos a crédito pendientes de pago.
                        </td>
                      </tr>
                    ) : (
                      repuestosPendientes.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5 font-mono font-black text-blue-700">
                            {c.correlativo}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">{c.fecha || '—'}</td>
                          <td className="py-2 px-2.5 font-bold text-slate-900">{c.nombreRepuesto}</td>
                          <td className="py-2 px-2.5 text-center font-semibold">
                            {c.cantidad !== undefined ? c.cantidad : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {c.costoUnitario !== undefined ? formatQuetzales(c.costoUnitario) : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                            {formatQuetzales(c.monto)}
                          </td>
                          <td className="py-2 px-2.5 font-semibold">{c.marcaProveedor}</td>
                          <td className="py-2 px-2.5">
                            <span className="font-black block">{c.placa}</span>
                            {c.modeloVehiculo && (
                              <span className="text-[10px] text-slate-500">{c.modeloVehiculo}</span>
                            )}
                          </td>
                          <td className="py-2 px-2.5">{c.numeroRuta || '—'}</td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            {c.fechaProximoPago || '—'}
                          </td>
                          <td className="py-2 px-2.5">
                            <span className="inline-flex px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-extrabold text-[10px]">
                              Crédito pendiente
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right print:hidden no-pdf-export">
                            <button
                              type="button"
                              onClick={() => abrirLiquidarPR(c)}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                            >
                              Marcar Pagado
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-amber-50 border-t-2 border-amber-300 font-black text-amber-950">
                      <td colSpan={5} className="py-2.5 px-3 text-right uppercase">
                        Total crédito pendiente de repuestos:
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-xs whitespace-nowrap">
                        {formatQuetzales(totalCreditoRepuestos)}
                      </td>
                      <td colSpan={6} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 1.2 CRÉDITO — Ya Pagado */}
          {filtroEstado !== 'pendiente' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs sm:text-sm font-black text-emerald-900 uppercase">
                    1.2 CRÉDITO — Ya Pagado / Compras Liquidadas ({repuestosPagados.length})
                  </h3>
                </div>
                <span className="text-xs font-black text-emerald-900">
                  {formatQuetzales(totalEfectivoRepuestos + totalTransaccionRepuestos)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold uppercase text-[10px]">
                      <th className="py-2 px-2.5">Correlativo</th>
                      <th className="py-2 px-2.5">Fecha compra</th>
                      <th className="py-2 px-2.5">Fecha pago</th>
                      <th className="py-2 px-2.5">Descripción del repuesto</th>
                      <th className="py-2 px-2.5 text-center">Cant.</th>
                      <th className="py-2 px-2.5 text-right">Subtotal</th>
                      <th className="py-2 px-2.5">Proveedor / Marca</th>
                      <th className="py-2 px-2.5">Vehículo / Placa</th>
                      <th className="py-2 px-2.5">Nº de Ruta</th>
                      <th className="py-2 px-2.5">Forma de pago</th>
                      <th className="py-2 px-2.5">Nº de Voucher</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {repuestosPagados.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-6 text-center text-slate-400">
                          No hay compras de repuestos pagadas con los filtros actuales.
                        </td>
                      </tr>
                    ) : (
                      repuestosPagados.map((c) => {
                        const fp = obtenerFormaPagoPR(c);
                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-2 px-2.5 font-mono font-black text-blue-700">
                              {c.correlativo}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">{c.fecha || '—'}</td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              {c.fechaPagoCancelado || c.fecha || '—'}
                            </td>
                            <td className="py-2 px-2.5 font-bold text-slate-900">
                              {c.nombreRepuesto}
                            </td>
                            <td className="py-2 px-2.5 text-center font-semibold">
                              {c.cantidad !== undefined ? c.cantidad : '—'}
                            </td>
                            <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                              {formatQuetzales(c.monto)}
                            </td>
                            <td className="py-2 px-2.5 font-semibold">{c.marcaProveedor}</td>
                            <td className="py-2 px-2.5">
                              <span className="font-black block">{c.placa}</span>
                              {c.modeloVehiculo && (
                                <span className="text-[10px] text-slate-500">{c.modeloVehiculo}</span>
                              )}
                            </td>
                            <td className="py-2 px-2.5">{c.numeroRuta || '—'}</td>
                            <td className="py-2 px-2.5">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                  fp === 'Efectivo'
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}
                              >
                                {fp}
                              </span>
                            </td>
                            <td className="py-2 px-2.5">{c.voucher || '—'}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-blue-50/70 border-t border-slate-300 font-bold text-slate-900">
                      <td colSpan={5} className="py-2 px-3 text-right uppercase">
                        Total pagado en efectivo:
                      </td>
                      <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                        {formatQuetzales(totalEfectivoRepuestos)}
                      </td>
                      <td colSpan={5} />
                    </tr>
                    <tr className="bg-emerald-50 border-t border-slate-200 font-bold text-slate-900">
                      <td colSpan={5} className="py-2 px-3 text-right uppercase">
                        Total pagado por transacción bancaria:
                      </td>
                      <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                        {formatQuetzales(totalTransaccionRepuestos)}
                      </td>
                      <td colSpan={5} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* =============================================================
            SECCIÓN 2 — REGISTRO DE PAGOS DE MANO DE OBRA
           ============================================================= */}
        <section className="space-y-6">
          <div className="flex items-center gap-2.5 border-b border-slate-300 pb-2">
            <Wrench className="w-5 h-5 text-blue-700" />
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900">
              SECCIÓN 2 — REGISTRO DE PAGOS DE MANO DE OBRA
            </h2>
          </div>

          {/* 2.1 CRÉDITO — Pendiente de Pago */}
          {filtroEstado !== 'pagado' && filtroFormaPago === 'todas' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs sm:text-sm font-black text-amber-900 uppercase">
                    2.1 CRÉDITO — Pendiente de Pago ({manoObraPendiente.length})
                  </h3>
                </div>
                <span className="text-xs font-black text-amber-900">
                  {formatQuetzales(totalCreditoManoObra)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold uppercase text-[10px]">
                      <th className="py-2 px-2.5">Correlativo</th>
                      <th className="py-2 px-2.5">Fecha</th>
                      <th className="py-2 px-2.5">Trabajo realizado</th>
                      <th className="py-2 px-2.5">Tiempo estimado</th>
                      <th className="py-2 px-2.5 text-right">Costo total</th>
                      <th className="py-2 px-2.5">Vehículo / Placa</th>
                      <th className="py-2 px-2.5">Piloto</th>
                      <th className="py-2 px-2.5">Nº de Ruta</th>
                      <th className="py-2 px-2.5">Próx. Pago</th>
                      <th className="py-2 px-2.5">Observaciones</th>
                      <th className="py-2 px-2.5 text-right print:hidden no-pdf-export">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {manoObraPendiente.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-6 text-center text-slate-400">
                          No hay pagos de mano de obra a crédito pendientes de pago.
                        </td>
                      </tr>
                    ) : (
                      manoObraPendiente.map((p) => {
                        const veh = vehiculos.find(
                          (v) => v.placa.toUpperCase() === (p.placa || '').toUpperCase()
                        );
                        return (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-2 px-2.5 font-mono font-black text-blue-700">
                              {p.correlativo}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">{p.fecha || '—'}</td>
                            <td className="py-2 px-2.5 font-bold text-slate-900">
                              {p.trabajoRealizado || p.tipoMantenimiento}
                            </td>
                            <td className="py-2 px-2.5">{p.tiempoEstimado || '—'}</td>
                            <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                              {formatQuetzales(p.monto)}
                            </td>
                            <td className="py-2 px-2.5">
                              <span className="font-black block">{p.placa}</span>
                              {p.modeloVehiculo && (
                                <span className="text-[10px] text-slate-500">
                                  {p.modeloVehiculo}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5">{p.piloto || veh?.piloto || '—'}</td>
                            <td className="py-2 px-2.5">{p.numeroRuta || '—'}</td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              {p.fechaProximoPago || '—'}
                            </td>
                            <td className="py-2 px-2.5">{p.observaciones || '—'}</td>
                            <td className="py-2 px-2.5 text-right print:hidden no-pdf-export">
                              <button
                                type="button"
                                onClick={() => abrirLiquidarPM(p)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                              >
                                Marcar Pagado
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-amber-50 border-t-2 border-amber-300 font-black text-amber-950">
                      <td colSpan={4} className="py-2.5 px-3 text-right uppercase">
                        Total crédito pendiente de mano de obra:
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-xs whitespace-nowrap">
                        {formatQuetzales(totalCreditoManoObra)}
                      </td>
                      <td colSpan={6} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 2.2 PAGOS REALIZADOS (Efectivo y Transacción) */}
          {filtroEstado !== 'pendiente' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs sm:text-sm font-black text-slate-900 uppercase">
                  2.2 PAGOS REALIZADOS — MANO DE OBRA
                </h3>
              </div>

              {/* Subsección 2.2A: Pagado en Efectivo */}
              {filtroFormaPago !== 'transaccion' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-4 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-blue-900 uppercase">
                      <Banknote className="w-4 h-4 text-blue-700" />
                      Pagado en Efectivo ({manoObraEfectivo.length})
                    </span>
                    <span className="text-xs font-black text-blue-900">
                      {formatQuetzales(totalEfectivoManoObra)}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-800 text-white font-extrabold uppercase text-[10px]">
                          <th className="py-2 px-2.5">Correlativo</th>
                          <th className="py-2 px-2.5">Fecha del servicio</th>
                          <th className="py-2 px-2.5">Fecha de pago</th>
                          <th className="py-2 px-2.5">Trabajo realizado</th>
                          <th className="py-2 px-2.5 text-right">Costo total</th>
                          <th className="py-2 px-2.5">Vehículo / Placa</th>
                          <th className="py-2 px-2.5">Piloto</th>
                          <th className="py-2 px-2.5">Nº de Ruta</th>
                          <th className="py-2 px-2.5">Nº de Voucher</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {manoObraEfectivo.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-5 text-center text-slate-400">
                              No hay pagos de mano de obra en efectivo.
                            </td>
                          </tr>
                        ) : (
                          manoObraEfectivo.map((p) => {
                            const veh = vehiculos.find(
                              (v) => v.placa.toUpperCase() === (p.placa || '').toUpperCase()
                            );
                            return (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="py-2 px-2.5 font-mono font-black text-blue-700">
                                  {p.correlativo}
                                </td>
                                <td className="py-2 px-2.5 whitespace-nowrap">{p.fecha || '—'}</td>
                                <td className="py-2 px-2.5 whitespace-nowrap">
                                  {p.fechaPagoCancelado || p.fecha || '—'}
                                </td>
                                <td className="py-2 px-2.5 font-bold text-slate-900">
                                  {p.trabajoRealizado || p.tipoMantenimiento}
                                </td>
                                <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                                  {formatQuetzales(p.monto)}
                                </td>
                                <td className="py-2 px-2.5">
                                  <span className="font-black block">{p.placa}</span>
                                  {p.modeloVehiculo && (
                                    <span className="text-[10px] text-slate-500">
                                      {p.modeloVehiculo}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2.5">{p.piloto || veh?.piloto || '—'}</td>
                                <td className="py-2 px-2.5">{p.numeroRuta || '—'}</td>
                                <td className="py-2 px-2.5">{p.voucher || '—'}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-blue-50 border-t-2 border-blue-300 font-black text-blue-950">
                          <td colSpan={4} className="py-2.5 px-3 text-right uppercase">
                            Total pagado en efectivo (Mano de Obra):
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-xs whitespace-nowrap">
                            {formatQuetzales(totalEfectivoManoObra)}
                          </td>
                          <td colSpan={4} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Subsección 2.2B: Pagado por Transacción */}
              {filtroFormaPago !== 'efectivo' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-900 uppercase">
                      <CreditCard className="w-4 h-4 text-emerald-700" />
                      Pagado por Transacción ({manoObraTransaccion.length})
                    </span>
                    <span className="text-xs font-black text-emerald-900">
                      {formatQuetzales(totalTransaccionManoObra)}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-800 text-white font-extrabold uppercase text-[10px]">
                          <th className="py-2 px-2.5">Correlativo</th>
                          <th className="py-2 px-2.5">Fecha del servicio</th>
                          <th className="py-2 px-2.5">Fecha de pago</th>
                          <th className="py-2 px-2.5">Trabajo realizado</th>
                          <th className="py-2 px-2.5 text-right">Costo total</th>
                          <th className="py-2 px-2.5">Vehículo / Placa</th>
                          <th className="py-2 px-2.5">Piloto</th>
                          <th className="py-2 px-2.5">Nº de Ruta</th>
                          <th className="py-2 px-2.5">Nº de Voucher</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {manoObraTransaccion.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-5 text-center text-slate-400">
                              No hay pagos de mano de obra por transacción.
                            </td>
                          </tr>
                        ) : (
                          manoObraTransaccion.map((p) => {
                            const veh = vehiculos.find(
                              (v) => v.placa.toUpperCase() === (p.placa || '').toUpperCase()
                            );
                            return (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="py-2 px-2.5 font-mono font-black text-blue-700">
                                  {p.correlativo}
                                </td>
                                <td className="py-2 px-2.5 whitespace-nowrap">{p.fecha || '—'}</td>
                                <td className="py-2 px-2.5 whitespace-nowrap">
                                  {p.fechaPagoCancelado || p.fecha || '—'}
                                </td>
                                <td className="py-2 px-2.5 font-bold text-slate-900">
                                  {p.trabajoRealizado || p.tipoMantenimiento}
                                </td>
                                <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">
                                  {formatQuetzales(p.monto)}
                                </td>
                                <td className="py-2 px-2.5">
                                  <span className="font-black block">{p.placa}</span>
                                  {p.modeloVehiculo && (
                                    <span className="text-[10px] text-slate-500">
                                      {p.modeloVehiculo}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2.5">{p.piloto || veh?.piloto || '—'}</td>
                                <td className="py-2 px-2.5">{p.numeroRuta || '—'}</td>
                                <td className="py-2 px-2.5">{p.voucher || '—'}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-emerald-50 border-t-2 border-emerald-300 font-black text-emerald-950">
                          <td colSpan={4} className="py-2.5 px-3 text-right uppercase">
                            Total pagado por transacción (Mano de Obra):
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-xs whitespace-nowrap">
                            {formatQuetzales(totalTransaccionManoObra)}
                          </td>
                          <td colSpan={4} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* =============================================================
            RESUMEN GENERAL
           ============================================================= */}
        <section className="border-t-2 border-slate-900 pt-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-blue-700" />
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900">
              RESUMEN GENERAL
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50">
              <span className="block text-[10px] font-extrabold text-amber-800 uppercase">
                Total crédito pendiente (Repuestos + Mano de Obra)
              </span>
              <span className="block text-xl font-black text-amber-950 mt-1">
                {formatQuetzales(resumenGeneral.totalCreditoPendiente)}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-blue-300 bg-blue-50">
              <span className="block text-[10px] font-extrabold text-blue-800 uppercase">
                Total pagado en efectivo (Repuestos + Mano de Obra)
              </span>
              <span className="block text-xl font-black text-blue-950 mt-1">
                {formatQuetzales(resumenGeneral.totalPagadoEfectivo)}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50">
              <span className="block text-[10px] font-extrabold text-emerald-800 uppercase">
                Total pagado por transacción (Repuestos + Mano de Obra)
              </span>
              <span className="block text-xl font-black text-emerald-950 mt-1">
                {formatQuetzales(resumenGeneral.totalPagadoTransaccion)}
              </span>
            </div>

            <div className="p-4 rounded-xl border-2 border-slate-900 bg-slate-900 text-white">
              <span className="block text-[10px] font-extrabold text-blue-300 uppercase">
                Gran Total del Periodo
              </span>
              <span className="block text-xl font-black text-white mt-1">
                {formatQuetzales(resumenGeneral.granTotal)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Modal: Marcar Registro a Crédito como Pagado desde el Informe General */}
      {(pagoModalPR || pagoModalPM) && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <form
            onSubmit={confirmarLiquidacion}
            className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Registrar Pago de {(pagoModalPR || pagoModalPM)?.correlativo}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPagoModalPR(null);
                  setPagoModalPM(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Al confirmar, el registro se moverá automáticamente de Crédito Pendiente a Pagos Realizados.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Forma de pago</label>
              <div className="grid grid-cols-2 gap-2">
                {(['Efectivo', 'Transacción bancaria'] as FormaPagoDetalle[]).map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setModalFormaPago(fp)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      modalFormaPago === fp
                        ? 'bg-slate-800 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {fp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Número de Voucher / Factura
              </label>
              <input
                type="text"
                value={modalVoucher}
                onChange={(e) => setModalVoucher(e.target.value)}
                placeholder="Ingrese N.º de voucher o transacción"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de pago</label>
              <input
                type="date"
                value={modalFechaPago}
                onChange={(e) => setModalFechaPago(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPagoModalPR(null);
                  setPagoModalPM(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoPago}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{guardandoPago ? 'Guardando...' : 'Confirmar Pago'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
