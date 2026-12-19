import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Открытые диалоги в порядке монтирования: удерживает Tab только последний
// (верхний) из них, чтобы вложенные диалоги и карточка задания не спорили.
const dialogStack: symbol[] = [];

/**
 * Фокус модального диалога: при открытии фокус переходит на контейнер
 * диалога, Tab и Shift+Tab не выпускают фокус за его пределы, а при
 * закрытии фокус возвращается на элемент, активный до открытия (если он
 * ещё есть на странице). Если диалогов несколько, клавиатуру удерживает
 * только самый верхний (открытый последним).
 */
export function useDialogFocus(dialogRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const id = Symbol('dialog');
    dialogStack.push(id);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') {
        return;
      }
      if (dialogStack[dialogStack.length - 1] !== id) {
        return;
      }

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const active = document.activeElement;
      const currentIndex = active instanceof HTMLElement ? focusable.indexOf(active) : -1;

      if (event.shiftKey) {
        if (currentIndex <= 0) {
          event.preventDefault();
          focusable[focusable.length - 1]?.focus();
        }
        return;
      }

      if (currentIndex === -1 || currentIndex === focusable.length - 1) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const stackIndex = dialogStack.lastIndexOf(id);
      if (stackIndex !== -1) {
        dialogStack.splice(stackIndex, 1);
      }
      if (
        previouslyFocused !== null &&
        previouslyFocused !== document.body &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, [dialogRef]);
}
