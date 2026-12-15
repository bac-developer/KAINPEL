# Security Specification — SD BOPKRI Gondolayu Pemantauan Nilai-Nilai Kebopkrian

## 1. Data Invariants
1. **No Self-Assigned Active Roles**: Any newly registered user creating `/users/{uid}` (except the bootstrapped admin email with `email_verified == true`) MUST have `role == 'pending'` and `status == 'pending'`. Only an Admin can promote `status` to `'verified'` and assign `'guru'` or `'orangtua'`.
2. **Class & Child Isolation**:
   - An Orang Tua user can ONLY read/list `/students`, `/daily_assessments`, and `/weekly_reflections` where `resource.data.parentUid == request.auth.uid`.
   - A Guru user can ONLY read/list `/students`, `/daily_assessments`, and `/weekly_reflections` where `request.auth.uid in resource.data.teacherUids`.
   - Neither Parent nor Teacher can read `/users/{otherUid}` (PII isolation).
3. **Assessor Field Integrity (Tiered Updates)**:
   - Parents can ONLY mutate `parentChecks`, `parentNotes`, and `updatedAt` on `/daily_assessments`, and `goodBehavior`, `needsGuidance`, `appreciation`, `parentSignatureDate`, `updatedAt` on `/weekly_reflections`.
   - Teachers can ONLY mutate `teacherChecks`, `teacherNotes`, and `updatedAt` on `/daily_assessments`, and `teacherFeedback`, `updatedAt` on `/weekly_reflections`.
   - Only Admin can mutate `integrityFlag`, `adminNote`, `rubric_config`, `students`, or delete assessment/reflection records.
4. **Referential Integrity & Temporal Integrity**:
   - Every `/daily_assessments` and `/weekly_reflections` document must reference an existing `/students/{studentId}` on creation and match its `classId`, `parentUid`, and `teacherUids`.
   - `createdAt` and `updatedAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` and `createdAt` is immutable on update.
5. **Litbang Once-Per-Semester & Role Visibility**:
   - Every `/litbang_submissions/{litbangId}` document ID must deterministically equal `${parentUid}_${semesterKey}` and can only be created once by a verified `orangtua` user (`allow update: if false`).
   - Only the submitting parent (`parentUid == request.auth.uid`), Kepala Sekolah (`isPrincipal()`), and Superadmin (`isBootstrappedAdmin()`) can read/list `/litbang_submissions`. Teachers and regular non-superadmin admins are denied.
6. **Litbang Polling Integrity & Atomicity**:
   - Only Superadmin (`isBootstrappedAdmin()`) can create, toggle/edit, or delete `/litbang_polls/{pollId}`.
   - Only verified `orangtua` users can vote, exactly once per poll, via an atomic transaction creating `/litbang_poll_votes/{pollId}_{parentUid}` and incrementing only the chosen option's count in `voteCounts` + `totalVotes` by `+1`.
   - All verified users can read `/litbang_polls` aggregate results to display live charts/diagrams, while individual vote documents remain isolated to the voter and Superadmin.

## 2. "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Unprivileged user creates `/users/{uid}` with `role: "admin", status: "verified"`.
2. **Self-Verified Teacher Escalation**: Unprivileged user creates `/users/{uid}` with `role: "guru", status: "verified"`.
3. **Ghost Field Injection (Shadow Update)**: Verified parent updates `/users/{uid}` adding `{ isVerified: true }` or changing `status: "verified"`.
4. **Cross-Parent Student Read**: Parent A requests `get` or `list` on `/students/{studentB}` where `parentUid != ParentA.uid`.
5. **Cross-Class Teacher Read**: Teacher of Class 1.1 lists `/daily_assessments` where `teacherUids` does not contain Teacher 1.1's UID.
6. **Parent Forging Teacher Checklist**: Parent updates `/daily_assessments/{id}` changing `teacherChecks` or `teacherNotes`.
7. **Teacher Forging Parent Checklist**: Class teacher updates `/daily_assessments/{id}` changing `parentChecks` or `parentNotes`.
8. **Unverified Email Spoofing**: User with `email: "bogotaacademiccenter@gmail.com"` or `"ppdb.sdbogota@gmail.com"` and `email_verified: false` attempts Admin read/write.
9. **ID Poisoning**: User attempts to write `/daily_assessments/{1500_char_id}` or ID containing spaces/`$`/`.` characters.
10. **Non-Admin Rubric Tampering**: Teacher or Parent attempts to update `/rubric_config/default` to alter indicators.
11. **Non-Admin Assessment Deletion**: Parent or Teacher attempts to delete `/daily_assessments/{id}` to erase low scores.
12. **Client Timestamp Forgery**: User creates `/activity_logs/{id}` with a backdated `createdAt` timestamp (`!= request.time`) or `actorUid != request.auth.uid`.
13. **Duplicate Student Claim Hijack**: Parent B attempts to overwrite `/student_claims/{claimId}` or `/students/{studentId}` already owned by Parent A.
14. **Litbang Duplicate Semester / Unauthorized Viewer**: Parent attempts to update/resubmit `/litbang_submissions/{uid}_{semesterKey}` in the same semester, or a Guru / regular Admin attempts to list `/litbang_submissions`.
15. **Non-Superadmin Poll Creation / Vote Stuffing**: Teacher, Parent, or regular Admin attempts to create `/litbang_polls/{pollId}`, vote twice, or increment `voteCounts` without an atomic `/litbang_poll_votes` write.
