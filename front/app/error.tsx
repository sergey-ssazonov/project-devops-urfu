"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="p-8 text-center">
      <p>Не удалось загрузить данные. Попробуйте ещё раз.</p>
      <button type="button" onClick={reset} className="mt-4 underline">
        Повторить
      </button>
    </div>
  );
}
