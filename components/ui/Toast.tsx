/** One line of feedback above the dock. The page owns the text and when it clears. */
export default function Toast({ message, testId }: { message: string | null; testId?: string }) {
  if (!message) return null;
  return (
    <p className="toast" role="status" data-testid={testId}>
      {message}
    </p>
  );
}
