import React, { useCallback } from 'react';
import { UploadCloud } from 'lucide-react';

interface FileUploadProps {
  label: string;
  accept?: string;
  onFilesSelected: (files: File[]) => void;
  selectedFiles: File[];
  color: 'blue' | 'green';
  allowMultiple?: boolean;
}

export const FileUpload: React.FC<FileUploadProps> = ({ 
  label, 
  accept = '.csv', 
  onFilesSelected, 
  selectedFiles, 
  color,
  allowMultiple = false
}) => {
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const items = e.dataTransfer.items;
    const validFiles: File[] = [];

    // Helper to process items and filter out directories
    const processItems = () => {
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.kind === 'file') {
            // Use webkitGetAsEntry to detect directories if available
            const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
            if (entry && entry.isDirectory) {
              console.warn(`Skipping directory: ${entry.name}`);
              continue;
            }
            const file = item.getAsFile();
            if (file) {
              validFiles.push(file);
            }
          }
        }
      } else if (e.dataTransfer.files) {
        // Fallback for browsers that don't support DataTransferItems
        for (let i = 0; i < e.dataTransfer.files.length; i++) {
          const file = e.dataTransfer.files[i];
          // Basic heuristic: extremely large size or no type *might* be a folder, 
          // but true directory detection without API is hard. 
          // Relying on items loop above for modern browsers.
          validFiles.push(file);
        }
      }

      if (validFiles.length > 0) {
        if (allowMultiple) {
          // If in modification mode (drag drop on existing), usually we replace or merge. 
          // Here we invoke the callback with the NEW files dropped.
          onFilesSelected(validFiles);
        } else {
          onFilesSelected([validFiles[0]]);
        }
      }
    };

    processItems();
  }, [onFilesSelected, allowMultiple]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      if (allowMultiple) {
        onFilesSelected(files);
      } else {
        onFilesSelected([files[0]]);
      }
    }
  };

  const borderColor = color === 'blue' ? 'border-blue-400 hover:border-blue-600 bg-blue-50' : 'border-green-400 hover:border-green-600 bg-green-50';
  const textColor = color === 'blue' ? 'text-blue-600' : 'text-green-600';
  const iconBg = color === 'blue' ? 'bg-blue-100' : 'bg-green-100';

  return (
    <div 
      className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${borderColor} relative group`}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
    >
      <input 
        type="file" 
        accept={accept} 
        onChange={handleChange} 
        className="hidden" 
        id={`file-upload-${label}`}
        multiple={allowMultiple}
      />
      <label htmlFor={`file-upload-${label}`} className="cursor-pointer flex flex-col items-center justify-center w-full h-full">
        <div className={`p-3 rounded-full mb-3 ${iconBg} group-hover:scale-110 transition-transform`}>
            <UploadCloud className={`w-8 h-8 ${textColor}`} />
        </div>
        <span className="font-semibold text-gray-700 text-lg">{label}</span>
        
        <div className="mt-3 text-sm text-gray-500 w-full px-4">
          {selectedFiles.length > 0 ? (
            <div className="flex flex-col items-center gap-1">
              <span className="font-bold text-gray-900">
                {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''} selected
              </span>
              <div className="flex flex-wrap justify-center gap-1 max-w-full">
                {selectedFiles.slice(0, 3).map((f, i) => (
                  <span key={i} className="inline-block max-w-[150px] truncate px-2 py-1 bg-white border rounded text-xs text-gray-600 shadow-sm">
                    {f.name}
                  </span>
                ))}
                {selectedFiles.length > 3 && (
                  <span className="px-2 py-1 bg-white border rounded text-xs text-gray-500 shadow-sm">
                    +{selectedFiles.length - 3} more
                  </span>
                )}
              </div>
              <span className="text-xs text-indigo-500 mt-1 font-medium">Click or Drop to change</span>
            </div>
          ) : (
             <span>
                {allowMultiple ? "Drag & drop CSV files" : "Drag & drop CSV file"} <br/> or click to browse
             </span>
          )}
        </div>
      </label>
    </div>
  );
};