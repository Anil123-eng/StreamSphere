// In-memory metrics counters for basic observability.

class Counter {
  private value = 0;

  inc(amount = 1): void {
    this.value += amount;
  }

  get(): number {
    return this.value;
  }
}

export class Metrics {
  private requestsTotal = new Counter();
  private requestsByLabels = new Map<string, Counter>();
  private errorsTotal = new Counter();
  private latencySeconds: number[] = [];

  recordRequest(method: string, path: string, status: number, durationSeconds: number): void {
    this.requestsTotal.inc();
    const key = `${method}|${path}|${status}`;
    let counter = this.requestsByLabels.get(key);
    if (!counter) {
      counter = new Counter();
      this.requestsByLabels.set(key, counter);
    }
    counter.inc();
    if (status >= 500) {
      this.errorsTotal.inc();
    }
    this.latencySeconds.push(durationSeconds);
    if (this.latencySeconds.length > 1000) {
      this.latencySeconds = this.latencySeconds.slice(-1000);
    }
  }

  getRequestsTotal(): number {
    return this.requestsTotal.get();
  }

  getErrorsTotal(): number {
    return this.errorsTotal.get();
  }

  toPrometheusText(): string {
    const lines: string[] = [];
    lines.push("# HELP streamsphere_requests_total Total number of HTTP requests.");
    lines.push("# TYPE streamsphere_requests_total counter");
    lines.push(`streamsphere_requests_total ${this.getRequestsTotal()}`);
    lines.push("");
    lines.push("# HELP streamsphere_requests_by_method_path_status Requests by method, path, and status.");
    lines.push("# TYPE streamsphere_requests_by_method_path_status counter");
    for (const [key, counter] of this.requestsByLabels.entries()) {
      const [method, path, status] = key.split("|");
      const escapedPath = path.replace(/"/g, '\\"');
      lines.push(
        `streamsphere_requests_by_method_path_status{method="${method}",path="${escapedPath}",status="${status}"} ${counter.get()}`,
      );
    }
    lines.push("");
    lines.push("# HELP streamsphere_errors_total Total number of 5xx errors.");
    lines.push("# TYPE streamsphere_errors_total counter");
    lines.push(`streamsphere_errors_total ${this.getErrorsTotal()}`);
    lines.push("");
    lines.push("# HELP streamsphere_request_duration_seconds HTTP request duration in seconds.");
    lines.push("# TYPE streamsphere_request_duration_seconds histogram");
    const latencies = [...this.latencySeconds].sort((a, b) => a - b);
    for (const le of [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, Infinity]) {
      const count = latencies.filter((l) => l <= le).length;
      lines.push(`streamsphere_request_duration_seconds_bucket{le="${le}"} ${count}`);
    }
    lines.push(`streamsphere_request_duration_seconds_sum ${latencies.reduce((a, b) => a + b, 0)}`);
    lines.push(`streamsphere_request_duration_seconds_count ${latencies.length}`);
    return lines.join("\n") + "\n";
  }
}

export const metrics = new Metrics();
