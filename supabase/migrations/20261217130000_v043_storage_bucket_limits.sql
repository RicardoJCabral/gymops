-- v0.43 security audit: the work-order-photos bucket had no file_size_limit or
-- allowed_mime_types set at the storage-bucket level. The bucket is private and object-level
-- RLS already restricts WHO can upload (work order assignee or org admin/manager, see
-- work_order_photos_storage_rw policy), but nothing stopped an authorized caller from uploading
-- an oversized file (storage-cost abuse) or a non-image file (e.g. text/html or image/svg+xml,
-- which can execute script/markup if a signed URL is ever opened directly in a browser tab).
-- The app itself only ever uploads image/jpeg or image/png (see src/services/photo-service.ts),
-- so this tightens the bucket to match actual legitimate usage without changing app behavior.
update storage.buckets
set file_size_limit = 15728640, -- 15 MiB
    allowed_mime_types = array['image/jpeg','image/png']
where id = 'work-order-photos';
