// Remote implementations replace mock methods one-for-one, with the SAME signatures (TypeScript checks the shapes
// the screens receive). Each area file exports `overrides`; index.ts installs them on the shared `api` object.
import type { api } from '../api';

export type Api = typeof api;
export type Overrides = { [N in keyof Api]?: { [K in keyof Api[N]]?: Api[N][K] } };
