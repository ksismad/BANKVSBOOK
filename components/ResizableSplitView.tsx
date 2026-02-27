import React, { useState, useRef, useEffect } from 'react';

interface Props {
  left: React.ReactNode;
  right: React.ReactNode;
  className?: string;
}

export const ResizableSplitView: React.FC<Props> = ({ left, right, className = "h-[600px]" }) => {
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    // Prevent text selection during drag
    document.body.style.userSelect = 'none';
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    let newPercent = ((e.clientX - containerRect.left) / containerRect.width) * 100;
    
    // Clamp between 20% and 80% to keep both visible
    newPercent = Math.min(Math.max(newPercent, 20), 80);
    
    setSplitPercent(newPercent);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    document.body.style.userSelect = '';
  };

  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
    };
  }, []);

  return (
    <div className={`flex flex-col lg:flex-row w-full ${className}`} ref={containerRef}>
      
      {/* Left Pane */}
      <div 
        className="w-full lg:h-full lg:w-[var(--split-percent)] h-1/2 flex flex-col min-w-0 transition-[width] duration-75 ease-out" 
        style={{ '--split-percent': `${splitPercent}%` } as React.CSSProperties}
      >
        <div className="h-full pr-0 lg:pr-2 pb-4 lg:pb-0">
            {left}
        </div>
      </div>

      {/* Divider Handle */}
      <div 
        className={`
          hidden lg:flex items-center justify-center
          w-4 cursor-col-resize z-20 -ml-2 -mr-2 relative
          group select-none
        `}
        onMouseDown={handleMouseDown}
      >
          {/* Visual line */}
          <div className={`
              h-12 w-1.5 rounded-full transition-colors duration-200
              ${isDragging ? 'bg-indigo-500' : 'bg-gray-300 group-hover:bg-indigo-400'}
          `}></div>
      </div>

      {/* Right Pane */}
      <div 
        className="w-full lg:h-full lg:w-[var(--remaining-percent)] h-1/2 flex flex-col min-w-0 transition-[width] duration-75 ease-out"
        style={{ '--remaining-percent': `${100 - splitPercent}%` } as React.CSSProperties}
      >
        <div className="h-full pl-0 lg:pl-2 pt-4 lg:pt-0">
            {right}
        </div>
      </div>
    </div>
  );
};