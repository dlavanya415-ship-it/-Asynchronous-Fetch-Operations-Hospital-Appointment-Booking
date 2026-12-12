export type TimingCategory = 'api_fetch' | 'card_render' | 'validation' | 'booking_submit';

export interface TimingSample {
  id: string;
  operation: string;
  category: TimingCategory;
  durationMs: number;
  success: boolean;
  recordedAt: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface CategorySummary {
  category: TimingCategory;
  count: number;
  successCount: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p95Ms: number;
  lastMs: number;
  lastRecordedAt: string;
}

export interface PerformanceReport {
  totalSamples: number;
  categories: Record<TimingCategory, CategorySummary>;
  recentSamples: TimingSample[];
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export class PerformanceTracker {
  private readonly maxSamples: number;
  private samples: TimingSample[] = [];
  private sequence = 0;

  constructor(maxSamples = 250) {
    this.maxSamples = Math.max(20, Math.min(2000, maxSamples));
  }

  public startTimer(
    operation: string,
    category: TimingCategory
  ): (success?: boolean, metadata?: Record<string, string | number | boolean>) => TimingSample {
    const start = nowMs();
    return (success = true, metadata?: Record<string, string | number | boolean>) => {
      const durationMs = Math.max(0, roundMs(nowMs() - start));
      return this.record(operation, category, durationMs, success, metadata);
    };
  }

  public record(
    operation: string,
    category: TimingCategory,
    durationMs: number,
    success = true,
    metadata?: Record<string, string | number | boolean>
  ): TimingSample {
    this.sequence += 1;
    const sample: TimingSample = {
      id: `perf_${this.sequence}`,
      operation,
      category,
      durationMs: Math.max(0, roundMs(durationMs)),
      success,
      recordedAt: new Date().toISOString(),
      metadata,
    };

    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
    return sample;
  }

  public measureSync<T>(
    operation: string,
    category: TimingCategory,
    fn: () => T,
    metadata?: Record<string, string | number | boolean>
  ): { result: T; sample: TimingSample } {
    const stop = this.startTimer(operation, category);
    try {
      const result = fn();
      const sample = stop(true, metadata);
      return { result, sample };
    } catch (error) {
      stop(false, metadata);
      throw error;
    }
  }

  public async measureAsync<T>(
    operation: string,
    category: TimingCategory,
    fn: () => Promise<T>,
    metadata?: Record<string, string | number | boolean>
  ): Promise<{ result: T; sample: TimingSample }> {
    const stop = this.startTimer(operation, category);
    try {
      const result = await fn();
      const sample = stop(true, metadata);
      return { result, sample };
    } catch (error) {
      stop(false, metadata);
      throw error;
    }
  }

  public getCategorySummary(category: TimingCategory): CategorySummary {
    const matching = this.samples.filter((s) => s.category === category);
    if (matching.length === 0) {
      return {
        category,
        count: 0,
        successCount: 0,
        minMs: 0,
        maxMs: 0,
        avgMs: 0,
        p95Ms: 0,
        lastMs: 0,
        lastRecordedAt: '',
      };
    }

    const sorted = [...matching].map((s) => s.durationMs).sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    const latest = matching[matching.length - 1];

    return {
      category,
      count: matching.length,
      successCount: matching.filter((s) => s.success).length,
      minMs: sorted[0],
      maxMs: sorted[sorted.length - 1],
      avgMs: roundMs(sum / matching.length),
      p95Ms: sorted[p95Index],
      lastMs: latest.durationMs,
      lastRecordedAt: latest.recordedAt,
    };
  }

  public getReport(recentLimit = 20): PerformanceReport {
    return {
      totalSamples: this.samples.length,
      categories: {
        api_fetch: this.getCategorySummary('api_fetch'),
        card_render: this.getCategorySummary('card_render'),
        validation: this.getCategorySummary('validation'),
        booking_submit: this.getCategorySummary('booking_submit'),
      },
      recentSamples: this.samples.slice(-Math.max(1, recentLimit)).reverse(),
    };
  }

  public clear(): void {
    this.samples = [];
  }
}

export const sharedPerformanceTracker = new PerformanceTracker();
