/// <reference lib="webworker" />
import { runFairSimulation } from '../services/fairEngine';
import type { FairScenario } from '../types/fair';

export interface SimulationWorkerRequest {
  requestId: number;
  scenario: FairScenario;
  trials: number;
}

export interface SimulationWorkerResponse {
  requestId: number;
  result?: unknown;
  error?: string;
}

self.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const { requestId, scenario, trials } = event.data;
  try {
    const result = runFairSimulation(scenario, trials);
    const response: SimulationWorkerResponse = { requestId, result };
    (self as unknown as Worker).postMessage(response);
  } catch (error: any) {
    const response: SimulationWorkerResponse = {
      requestId,
      error: error?.message || 'Simulation worker failure'
    };
    (self as unknown as Worker).postMessage(response);
  }
};

export {};
