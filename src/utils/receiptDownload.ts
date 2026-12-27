import type { AppModeConfig } from '../config';
import { formatDistance, formatMoney, getPaymentOption, getVehicleOption } from '../data/locations';
import type { Ride } from '../types';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['—'];
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function downloadRideReceipt(
  ride: Ride,
  config: AppModeConfig,
  receiptRef: string
): Promise<void> {
  const { t, mode } = config;
  const currency = ride.currency ?? config.currency;
  const paymentOpt = getPaymentOption(ride.paymentMethod, mode);
  const vehicleOpt = getVehicleOption(ride.vehicleType, mode);
  const dateObj = ride.updatedAt?.toDate() ?? ride.createdAt?.toDate() ?? new Date();
  const formattedDate = dateObj.toLocaleString(mode === 'espana' ? 'es-ES' : 'fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const totalFormatted = formatMoney(ride.priceFcfa, currency);
  const cleanRef = (receiptRef || `BR-${ride.id.slice(0, 6).toUpperCase()}`).replace(/[^a-zA-Z0-9_-]/g, '');

  try {
    const canvas = document.createElement('canvas');
    const width = 820;
    const height = 1080;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Background
    ctx.fillStyle = '#F5F5F4';
    ctx.fillRect(0, 0, width, height);

    // Card
    const pad = 44;
    const cardW = width - pad * 2;
    const cardH = height - pad * 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, cardH, 32);
    ctx.fill();

    // Header band
    ctx.fillStyle = '#0A0A0A';
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, 184, [32, 32, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 40px system-ui, -apple-system, sans-serif';
    ctx.fillText('Bama', pad + 44, pad + 82);
    const bWidth = ctx.measureText('Bama').width;
    ctx.fillStyle = '#FCD116';
    ctx.fillText('da', pad + 44 + bWidth, pad + 82);

    ctx.fillStyle = '#A3A3A3';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${t.receiptLabel.toUpperCase()} · ${cleanRef}`, pad + 44, pad + 132);

    ctx.fillStyle = '#00A651';
    ctx.beginPath();
    ctx.roundRect(width - pad - 210, pad + 52, 166, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      ride.paymentStatus === 'paid' ? t.receiptPaidTag : t.receiptCompletedTag,
      width - pad - 127,
      pad + 83
    );
    ctx.textAlign = 'left';

    // Total price highlight
    let y = pad + 265;
    ctx.fillStyle = '#525252';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(t.receiptTotalLabel, pad + 44, y);
    y += 58;
    ctx.fillStyle = '#00A651';
    ctx.font = '900 58px system-ui, -apple-system, sans-serif';
    ctx.fillText(totalFormatted, pad + 44, y);

    y += 38;
    ctx.fillStyle = '#737373';
    ctx.font = '600 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(formattedDate, pad + 44, y);

    // Divider
    y += 38;
    ctx.strokeStyle = '#E5E5E5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad + 44, y);
    ctx.lineTo(width - pad - 44, y);
    ctx.stroke();

    // Route section
    y += 48;
    ctx.fillStyle = '#0A0A0A';
    ctx.beginPath();
    ctx.arc(pad + 56, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 19px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#737373';
    ctx.fillText(t.fromWord.toUpperCase(), pad + 82, y - 2);
    y += 32;
    ctx.fillStyle = '#0A0A0A';
    ctx.font = '800 25px system-ui, -apple-system, sans-serif';
    for (const line of wrapLines(ctx, ride.pickupLabel, cardW - 140).slice(0, 2)) {
      ctx.fillText(line, pad + 82, y);
      y += 32;
    }

    y += 18;
    ctx.fillStyle = '#00A651';
    ctx.beginPath();
    ctx.arc(pad + 56, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 19px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#737373';
    ctx.fillText(t.toWord.toUpperCase(), pad + 82, y - 2);
    y += 32;
    ctx.fillStyle = '#0A0A0A';
    ctx.font = '800 25px system-ui, -apple-system, sans-serif';
    for (const line of wrapLines(ctx, ride.dropoffLabel, cardW - 140).slice(0, 2)) {
      ctx.fillText(line, pad + 82, y);
      y += 32;
    }

    // Divider
    y += 22;
    ctx.strokeStyle = '#E5E5E5';
    ctx.beginPath();
    ctx.moveTo(pad + 44, y);
    ctx.lineTo(width - pad - 44, y);
    ctx.stroke();

    // Key-value rows
    const rows: [string, string][] = [
      [t.passengerLabel.replace(':', ''), ride.passengerName || '—'],
      [t.driverLabel, ride.driverName ? `${ride.driverName}${ride.driverPlate ? ` (${ride.driverPlate})` : ''}` : '—'],
      [t.vehicleLabel, `${vehicleOpt.label}${ride.driverModel ? ` · ${ride.driverModel}` : ''}`],
      [t.paymentLabel, paymentOpt.label],
      [t.receiptDistanceLabel, `${formatDistance(ride.distanceKm)} · ${ride.durationMin} min`],
    ];

    if (ride.reviewRating) {
      rows.push([t.yourRatingLabel, `${'★'.repeat(ride.reviewRating)} (${ride.reviewRating}/5)`]);
    }

    y += 46;
    for (const [label, val] of rows) {
      ctx.fillStyle = '#737373';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, pad + 44, y);

      ctx.fillStyle = '#0A0A0A';
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(val.slice(0, 40), width - pad - 44, y);
      ctx.textAlign = 'left';
      y += 46;
    }

    // Footer
    ctx.fillStyle = '#737373';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.thanksRiding, width / 2, height - pad - 42);
    ctx.textAlign = 'left';

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (blob) {
      triggerBlobDownload(blob, `recibo-bamada-${cleanRef}.png`);
      return;
    }
  } catch {
    // Fallback to clean text receipt download if canvas export is unavailable
  }

  const textBody = [
    'BAMADA - RECIBO / REÇU',
    `Ref: ${cleanRef}`,
    `Fecha / Date: ${formattedDate}`,
    `Total: ${totalFormatted}`,
    `Pago / Paiement: ${paymentOpt.label}`,
    `Vehículo / Véhicule: ${vehicleOpt.label} ${ride.driverModel || ''}`,
    `Conductor / Chauffeur: ${ride.driverName || '—'} (${ride.driverPlate || '—'})`,
    `Pasajero / Passager: ${ride.passengerName}`,
    `Desde / De: ${ride.pickupLabel}`,
    `Hasta / Vers: ${ride.dropoffLabel}`,
    `Distancia / Distance: ${formatDistance(ride.distanceKm)} (${ride.durationMin} min)`,
    ride.reviewRating ? `Valoración / Note: ${ride.reviewRating}/5` : '',
    ride.reviewComment ? `Reseña / Avis: ${ride.reviewComment}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  triggerBlobDownload(
    new Blob([textBody], { type: 'text/plain;charset=utf-8' }),
    `recibo-bamada-${cleanRef}.txt`
  );
}
