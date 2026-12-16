export type YouTubeController = {
  destroy(): void;
  getCurrentTime?(): number;
  cueVideoById(options: {videoId:string; startSeconds:number}): void;
};
type YouTubeApi = {
  Player: new (frame: HTMLIFrameElement, options: {
    events: { onReady(event: {target:YouTubeController}): void; onError(): void };
  }) => YouTubeController;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoading: Promise<YouTubeApi> | undefined;

export function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiLoading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement('script');
    const previous = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(fail, 12000);
    const onReady = () => {
      if (!window.YT?.Player) return fail();
      cleanup();
      resolve(window.YT);
      previous?.();
    };
    function cleanup() {
      window.clearTimeout(timeout);
      if (window.onYouTubeIframeAPIReady === onReady) window.onYouTubeIframeAPIReady = previous;
    }
    function fail() {
      cleanup();
      script.remove();
      reject(new Error('YouTube player API unavailable'));
    }
    window.onYouTubeIframeAPIReady = onReady;
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => {
    apiLoading = undefined;
    throw error;
  });
  return apiLoading;
}
