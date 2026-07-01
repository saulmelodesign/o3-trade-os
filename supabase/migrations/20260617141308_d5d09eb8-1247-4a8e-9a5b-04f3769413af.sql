
CREATE POLICY "auth read message-attachments" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'message-attachments');
CREATE POLICY "auth upload message-attachments" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'message-attachments');
CREATE POLICY "auth delete message-attachments" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'message-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
