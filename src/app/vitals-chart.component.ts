import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

export interface VitalEntry {
  changedAt: unknown;
  bloodPressure: string;
  heartRate: string;
  glucose: string;
  oxygenSaturation: string;
}

interface ParsedEntry {
  date: Date;
  sys: number | null;
  dia: number | null;
  hr: number | null;
  glu: number | null;
  spo2: number | null;
}

@Component({
  selector: 'app-vitals-chart',
  standalone: true,
  template: `
    <div class="vitals-chart-wrap">
      <p class="vitals-chart-label">Tendencia de signos vitales</p>
      <canvas #canvas></canvas>
    </div>
  `,
  styles: [`
    .vitals-chart-wrap {
      padding: 20px 20px 12px;
      border-radius: 16px;
      border: 1px solid rgba(19, 93, 121, 0.1);
      background: #fff;
    }
    .vitals-chart-label {
      margin: 0 0 16px;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #b9933f;
    }
    canvas { max-height: 260px; }
  `],
})
export class VitalsChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() entries: VitalEntry[] = [];
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  private chart: Chart | null = null;
  private ready = false;

  ngAfterViewInit() {
    this.ready = true;
    this.buildChart();
  }

  ngOnChanges() {
    if (this.ready) this.buildChart();
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }

  private toDate(value: unknown): Date | null {
    if (!value) return null;
    if (typeof value === 'object' && 'toDate' in (value as object)) {
      return (value as { toDate: () => Date }).toDate();
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  private parseNum(raw: string | undefined | null): number | null {
    if (!raw) return null;
    const n = parseFloat(raw);
    return Number.isNaN(n) ? null : n;
  }

  private buildChart() {
    if (!this.canvasRef?.nativeElement) return;
    this.chart?.destroy();

    const parsed: ParsedEntry[] = this.entries
      .map((e) => {
        const date = this.toDate(e.changedAt);
        const parts = (e.bloodPressure ?? '').split('/');
        return {
          date,
          sys: this.parseNum(parts[0]),
          dia: this.parseNum(parts[1]),
          hr: this.parseNum(e.heartRate),
          glu: this.parseNum(e.glucose),
          spo2: this.parseNum(e.oxygenSaturation),
        };
      })
      .filter((e): e is ParsedEntry & { date: Date } => e.date !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    if (parsed.length === 0) return;

    const labels = parsed.map((e) =>
      e.date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
    );

    const baseDataset = {
      tension: 0.35,
      pointRadius: 4,
      pointHoverRadius: 6,
      borderWidth: 2,
      spanGaps: true,
    };

    this.chart = new Chart(this.canvasRef.nativeElement, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { ...baseDataset, label: 'Sistólica (mmHg)', data: parsed.map((e) => e.sys), borderColor: '#c0392b', backgroundColor: 'rgba(192,57,43,0.06)' },
          { ...baseDataset, label: 'Diastólica (mmHg)', data: parsed.map((e) => e.dia), borderColor: '#e67e22', backgroundColor: 'rgba(230,126,34,0.06)' },
          { ...baseDataset, label: 'Frec. cardiaca (lpm)', data: parsed.map((e) => e.hr), borderColor: '#8e44ad', backgroundColor: 'rgba(142,68,173,0.06)' },
          { ...baseDataset, label: 'Glucosa (mg/dL)', data: parsed.map((e) => e.glu), borderColor: '#27ae60', backgroundColor: 'rgba(39,174,96,0.06)' },
          { ...baseDataset, label: 'SpO₂ (%)', data: parsed.map((e) => e.spo2), borderColor: '#2980b9', backgroundColor: 'rgba(41,128,185,0.06)' },
        ],
      },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, font: { size: 11 } },
          },
        },
        scales: {
          y: {
            beginAtZero: false,
            grid: { color: 'rgba(0,0,0,0.05)' },
            ticks: { font: { size: 11 } },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, maxRotation: 30 },
          },
        },
      },
    });
  }
}
