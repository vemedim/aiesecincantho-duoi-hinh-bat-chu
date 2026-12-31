-- ============================================================================
-- Migration 002: Supabase Storage Bucket & Policies for Puzzle Images
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'question-images',
  'question-images',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access so players can view puzzle images without authentication
DROP POLICY IF EXISTS "Public read question images" ON storage.objects;
CREATE POLICY "Public read question images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'question-images');

-- Only authorized admins can upload, replace, or delete puzzle images
DROP POLICY IF EXISTS "Admins upload question images" ON storage.objects;
CREATE POLICY "Admins upload question images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'question-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admins update question images" ON storage.objects;
CREATE POLICY "Admins update question images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'question-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'question-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admins delete question images" ON storage.objects;
CREATE POLICY "Admins delete question images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'question-images' AND public.is_admin());
