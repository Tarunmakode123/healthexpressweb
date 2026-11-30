import React from 'react';
import { toast, Toaster } from 'react-hot-toast';

// Export the toast function for use throughout the app
export { toast };
export default toast;

// Optional provider component to render the toaster container
export const ToastProvider = ({ children }) => (
  <>
    {children}
    <Toaster
      position="top-right"
      toastOptions={{
        // Default options can be customized here
        style: {
          background: '#333',
          color: '#fff',
        },
        duration: 4000,
      }}
    />
  </>
);
