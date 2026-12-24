import * as tus from 'tus-js-client';

const projectRef = 'shcmvscstwatkbrssmpy';
const resumableEndpoint = `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`;
const resumableThreshold = 6 * 1024 * 1024;

export async function uploadStationFile(db, path, file, contentType, onProgress = () => {}) {
  if (file.size <= resumableThreshold) {
    return db.storage.from('station-media').upload(path, file, {
      contentType, cacheControl: '3600', upsert: false
    });
  }

  const { data: { session }, error: sessionError } = await db.auth.getSession();
  if (sessionError) return { data: null, error: sessionError };
  if (!session?.access_token) return { data: null, error: new Error('Your staff session expired. Sign in again before uploading.') };

  return new Promise(resolve => {
    const upload = new tus.Upload(file, {
      endpoint: resumableEndpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: 'Bearer ' + session.access_token,
        apikey: db.supabaseKey
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: resumableThreshold,
      metadata: {
        bucketName: 'station-media',
        objectName: path,
        contentType: contentType || file.type || 'application/octet-stream',
        cacheControl: '3600'
      },
      onError: error => resolve({ data: null, error }),
      onProgress: (uploaded, total) => onProgress(total ? Math.round(uploaded / total * 100) : 0),
      onSuccess: () => resolve({ data: { path }, error: null })
    });
    upload.findPreviousUploads().then(previous => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }).catch(error => resolve({ data: null, error }));
  });
}
