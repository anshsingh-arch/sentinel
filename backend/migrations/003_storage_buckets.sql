-- SENTINEL Migration 003: Private Evidence Storage Bucket & RLS Policies
-- Enforces strict per-user folder isolation: evidence/{user_id}/{conversation_id}/{file}

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'evidence',
    'evidence',
    FALSE,
    5242880, -- 5 MB
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/json']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Users can read their own evidence objects
CREATE POLICY "evidence_objects_select_own"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

-- Users can upload objects only into their own top-level UID folder
CREATE POLICY "evidence_objects_insert_own"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'evidence'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

-- Required alongside INSERT + SELECT for storage upsert support
CREATE POLICY "evidence_objects_update_own"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    WITH CHECK (
        bucket_id = 'evidence'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

-- Users can delete their own evidence objects
CREATE POLICY "evidence_objects_delete_own"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );
