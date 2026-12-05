import { config } from '../config';

// Transcoding client. Delegates the actual heavy work to the FastAPI processing
// service. The processing service itself uses ffmpeg or a documented mock. This
// client is retry-safe because job submission is idempotent (idempotency key).
export interface TranscodingClient {
  submitJob(input: { assetId: string; idempotencyKey: string; type: string }): Promise<{ jobId: string; status: string }>;
}

class ProcessingServiceClient implements TranscodingClient {
  async submitJob(input: { assetId: string; idempotencyKey: string; type: string }) {
    const res = await fetch(`${config.integrations.processingBaseUrl}/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      throw new Error(`processing service responded ${res.status}`);
    }
    return (await res.json()) as { jobId: string; status: string };
  }
}

export const transcoding: TranscodingClient = new ProcessingServiceClient();