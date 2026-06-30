import { Injectable } from '@angular/core';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';

export interface ConfigurationRecord {
  id: string;
  customerId: string;
  name: string;
  active: boolean;
  [key: string]: unknown;
}

export interface SaveConfigurationRequest {
  collectionName: string;
  customerId: string;
  data: object;
  id?: string;
}

export interface AreaOption {
  id: string;
  name: string;
  active: boolean;
}

export interface JobPosition extends ConfigurationRecord {
  areaId: string;
  areaName: string;
  customerUid: string;
}

export interface SaveJobPositionRequest {
  customerId: string;
  customerUid: string;
  createdBy: string;
  name: string;
  areaId: string;
  areaName: string;
  id?: string;
}

export interface SaveAreaRequest {
  name: string;
  createdBy?: string;
  customerId?: string;
  customerUid?: string;
  id?: string;
}

@Injectable({ providedIn: 'root' })
export class ConfigurationService {
  private readonly jobTypesCollection = 'jobtype';
  private readonly areasCollection = 'area';

  async getAreas(): Promise<AreaOption[]> {
    const snapshot = await getDocs(collection(db, this.areasCollection));

    return snapshot.docs
      .map((areaDoc) => {
        const data = areaDoc.data();
        const resolvedName = [
          data['name'],
          data['areaName'],
          data['nombre'],
          data['title'],
          data['label'],
        ].find((value) => typeof value === 'string' && value.trim().length > 0);

        return {
          id: areaDoc.id,
          name: typeof resolvedName === 'string' ? resolvedName.trim() : '',
          active: data['active'] !== false,
        };
      })
      .filter((area) => area.active && area.name)
      .sort((left, right) => left.name.localeCompare(right.name, 'es', { sensitivity: 'base' }));
  }

  async getJobPositions(customerId: string): Promise<JobPosition[]> {
    return this.getByCustomer<JobPosition>(this.jobTypesCollection, customerId);
  }

  async getJobPositionsByArea(customerId: string, areaId: string): Promise<JobPosition[]> {
    const jobTypesQuery = query(
      collection(db, this.jobTypesCollection),
      where('customerId', '==', customerId),
      where('areaId', '==', areaId),
    );
    const snapshot = await getDocs(jobTypesQuery);

    return snapshot.docs
      .map((jobTypeDoc) => ({
        id: jobTypeDoc.id,
        ...jobTypeDoc.data(),
      }) as JobPosition)
      .filter((jobType) => jobType.active !== false);
  }

  async saveJobPosition(request: SaveJobPositionRequest): Promise<string> {
    return this.saveConfiguration({
      collectionName: this.jobTypesCollection,
      customerId: request.customerId,
      id: request.id,
      data: {
        name: request.name,
        areaId: request.areaId,
        areaName: request.areaName,
        customerUid: request.customerUid,
        createdBy: request.createdBy,
      },
    });
  }

  async saveArea(request: SaveAreaRequest): Promise<string> {
    const areaRef = request.id
      ? doc(db, this.areasCollection, request.id)
      : doc(collection(db, this.areasCollection));

    await setDoc(areaRef, {
      id: areaRef.id,
      name: request.name.trim(),
      areaName: request.name.trim(),
      active: true,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      ...(request.createdBy ? { createdBy: request.createdBy } : {}),
      ...(request.customerId ? { customerId: request.customerId } : {}),
      ...(request.customerUid ? { customerUid: request.customerUid } : {}),
    }, { merge: true });

    return areaRef.id;
  }

  async deleteArea(id: string): Promise<void> {
    await setDoc(doc(db, this.areasCollection, id), {
      active: false,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }

  async deleteJobPosition(id: string): Promise<void> {
    await setDoc(doc(db, this.jobTypesCollection, id), {
      active: false,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }

  async getByCustomer<TConfiguration extends ConfigurationRecord>(
    collectionName: string,
    customerId: string,
  ): Promise<TConfiguration[]> {
    const configurationQuery = query(collection(db, collectionName), where('customerId', '==', customerId));
    const snapshot = await getDocs(configurationQuery);

    return snapshot.docs
      .map((configurationDoc) => ({
        id: configurationDoc.id,
        ...configurationDoc.data(),
      }) as TConfiguration)
      .filter((configuration) => configuration.active !== false);
  }

  async getById<TConfiguration extends ConfigurationRecord>(
    collectionName: string,
    id: string,
  ): Promise<TConfiguration | null> {
    const snapshot = await getDoc(doc(db, collectionName, id));

    if (!snapshot.exists()) {
      return null;
    }

    return {
      id: snapshot.id,
      ...snapshot.data(),
    } as TConfiguration;
  }

  async saveConfiguration(request: SaveConfigurationRequest): Promise<string> {
    const configurationRef = request.id
      ? doc(db, request.collectionName, request.id)
      : doc(collection(db, request.collectionName));

    await setDoc(configurationRef, {
      ...request.data,
      id: configurationRef.id,
      customerId: request.customerId,
      active: true,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    }, { merge: true });

    return configurationRef.id;
  }
}
