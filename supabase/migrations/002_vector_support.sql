-- Enable vector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Source chunks table
CREATE TABLE public.source_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.sources(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  content text NOT NULL,
  embedding vector(1536),
  chunk_index integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.source_chunks ENABLE ROW LEVEL SECURITY;

-- Policy for source_chunks
CREATE POLICY "Users can manage own source chunks"
  ON public.source_chunks FOR ALL
  USING (agent_id IN (
    SELECT id FROM public.agents WHERE user_id = auth.uid()
  ));

-- Indexes for vector search and cascades
CREATE INDEX idx_source_chunks_agent_id ON public.source_chunks(agent_id);
CREATE INDEX idx_source_chunks_source_id ON public.source_chunks(source_id);

-- Cosine similarity matching function
CREATE OR REPLACE FUNCTION public.match_chunks(
  query_embedding vector(1536),
  match_agent_id uuid,
  match_count int
)
RETURNS TABLE (
  id uuid,
  source_id uuid,
  agent_id uuid,
  content text,
  chunk_index integer,
  similarity double precision
)
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    sc.id,
    sc.source_id,
    sc.agent_id,
    sc.content,
    sc.chunk_index,
    1 - (sc.embedding <=> query_embedding) AS similarity
  FROM public.source_chunks sc
  WHERE sc.agent_id = match_agent_id
  ORDER BY sc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Atomic message count increment RPC to prevent race conditions
CREATE OR REPLACE FUNCTION public.increment_message_count(
  p_user_id uuid,
  p_year_month text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.message_counts (user_id, year_month, count)
  VALUES (p_user_id, p_year_month, 1)
  ON CONFLICT (user_id, year_month)
  DO UPDATE SET
    count = message_counts.count + 1,
    updated_at = now();
END;
$$;
