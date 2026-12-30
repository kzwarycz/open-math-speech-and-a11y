// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
/**
 * Port through which a host hands speech synthesis to this package.
 *
 * The package never imports host code. A host adapts its own text-to-speech
 * engine to this interface; the verbalizer itself only produces strings.
 */

export interface SpeakOptions {
  /** BCP-47 language tag. Defaults to `pl-PL`. */
  language?: string;
  /** 1.0 = engine default. */
  rate?: number;
  onDone?: () => void;
  onError?: (error: unknown) => void;
}

/** On-device speech synthesis, adapted by the host. */
export interface SpeechPort {
  speak(text: string, options?: SpeakOptions): void;
  stop(): void;
}
