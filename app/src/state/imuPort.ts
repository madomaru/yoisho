// The ONE place the app imports app/src/imu/ (owned by the IMU agent, contract interfaces §3).
export { createSitUpDetector, shouldIgnoreTap } from '../imu/detector'
export type { SitUpDetector } from '../imu/detector'
export { startImu, stopImu, sampleFromEvent } from '../imu/live'
