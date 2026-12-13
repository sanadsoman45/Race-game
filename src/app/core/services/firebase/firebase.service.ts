import { Injectable, inject, PLATFORM_ID } from '@angular/core';

import { isPlatformBrowser } from '@angular/common';

import { FirebaseApp, initializeApp, getApp, getApps } from 'firebase/app';

import { Firestore, getFirestore } from 'firebase/firestore';

import { Auth, getAuth } from 'firebase/auth';

import { Database, getDatabase } from 'firebase/database';

import { FirebaseStorage, getStorage } from 'firebase/storage';
import { environment } from '../../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class FirebaseService {
  private readonly platformId = inject(PLATFORM_ID);

  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private app: FirebaseApp | null = null;

  private firestore: Firestore | null = null;

  private auth: Auth | null = null;

  private database: Database | null = null;

  private storage: FirebaseStorage | null = null;

  constructor() {
    if (this.isBrowser) {
      this.initializeFirebase();
    }
  }

  private initializeFirebase(): void {
    this.app = getApps().length ? getApp() : initializeApp(environment.firebase);

    this.firestore = getFirestore(this.app);

    this.auth = getAuth(this.app);

    this.database = getDatabase(this.app);

    this.storage = getStorage(this.app, 'gs://f1-racing-d3bb3.firebasestorage.app');
  }

  getApp(): FirebaseApp | null {
    return this.app;
  }

  getFirestore(): Firestore | null {
    return this.firestore;
  }

  getAuth(): Auth | null {
    return this.auth;
  }

  getDatabase(): Database | null {
    return this.database;
  }

  getStorage(): FirebaseStorage | null {
    return this.storage;
  }

  isFirebaseAvailable(): boolean {
    return this.isBrowser && this.app !== null;
  }
}
