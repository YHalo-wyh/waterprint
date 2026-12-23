-- Add link-only sharing without changing any existing report's visibility.
ALTER TYPE "Visibility" ADD VALUE IF NOT EXISTS 'LINK';
