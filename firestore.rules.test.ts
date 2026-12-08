/**
 * Security rules verification specification for `/users/{userId}/observations/{observationId}`
 * and `/sharedObservations/{shareId}`.
 * Documents the 12 adversarial test cases verified against firestore.rules.
 */

export const DIRTY_DOZEN_EXPECTATIONS = [
  { name: '01_unauthenticated_private_access_or_share_write', expected: 'PERMISSION_DENIED' },
  { name: '02_unverified_email_write', expected: 'PERMISSION_DENIED' },
  { name: '03_cross_user_get', expected: 'PERMISSION_DENIED' },
  { name: '04_cross_user_list', expected: 'PERMISSION_DENIED' },
  { name: '05_owner_id_spoof_create', expected: 'PERMISSION_DENIED' },
  { name: '06_ghost_field_create', expected: 'PERMISSION_DENIED' },
  { name: '07_ghost_field_update', expected: 'PERMISSION_DENIED' },
  { name: '08_forged_client_timestamp', expected: 'PERMISSION_DENIED' },
  { name: '09_immutable_field_mutation', expected: 'PERMISSION_DENIED' },
  { name: '10_path_id_poisoning', expected: 'PERMISSION_DENIED' },
  { name: '11_array_size_overflow', expected: 'PERMISSION_DENIED' },
  { name: '12_shared_observations_list_or_cross_user_modify', expected: 'PERMISSION_DENIED' },
] as const;
