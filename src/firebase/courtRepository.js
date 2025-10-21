import {
  collection,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";
import { firestore } from "./firebaseClient";

const COURTS_COLLECTION = "courts";

/**
 * Initialize a court document with empty state if it doesn't exist
 */
const initializeCourtIfNeeded = async (courtId) => {
  if (!firestore) {
    return;
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);
  const courtSnapshot = await getDoc(courtRef);

  if (!courtSnapshot.exists()) {
    await setDoc(courtRef, {
      queue: [],
      matchStartTime: null,
      lastUpdated: serverTimestamp(),
    });
  }
};

/**
 * Initialize all courts
 */
const initializeCourts = async (courtIds) => {
  if (!firestore) {
    return;
  }

  await Promise.all(courtIds.map((id) => initializeCourtIfNeeded(id)));
};

/**
 * Subscribe to real-time updates for all courts
 * @param {string[]} courtIds - Array of court IDs to subscribe to
 * @param {function} onUpdate - Callback function called with updated courts data
 * @param {function} onError - Callback function called on error
 * @returns {function} Unsubscribe function
 */
const subscribeToCourts = (courtIds, onUpdate, onError) => {
  if (!firestore) {
    if (onError) {
      onError(new Error("Firestore is not initialized"));
    }
    return () => {};
  }

  const courtsRef = collection(firestore, COURTS_COLLECTION);
  const courtsData = {};

  // Create individual listeners for each court
  const unsubscribers = courtIds.map((courtId) => {
    const courtRef = doc(courtsRef, courtId);

    return onSnapshot(
      courtRef,
      (snapshot) => {
        if (snapshot.exists()) {
          courtsData[courtId] = {
            queue: snapshot.data().queue || [],
            matchStartTime: snapshot.data().matchStartTime || null,
          };
        } else {
          // Initialize court if it doesn't exist
          courtsData[courtId] = {
            queue: [],
            matchStartTime: null,
          };
          initializeCourtIfNeeded(courtId);
        }

        // Callback with updated data
        onUpdate({ ...courtsData });
      },
      (error) => {
        if (onError) {
          onError(error);
        }
      },
    );
  });

  // Return combined unsubscribe function
  return () => {
    unsubscribers.forEach((unsubscribe) => unsubscribe());
  };
};

/**
 * Add a player to a court's queue
 */
const addPlayerToCourt = async (courtId, entrant, isAdmin = false) => {
  if (!firestore) {
    throw new Error("Firestore is not initialized");
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);

  await runTransaction(firestore, async (transaction) => {
    const courtDoc = await transaction.get(courtRef);

    if (!courtDoc.exists()) {
      throw new Error("Court does not exist");
    }

    const courtData = courtDoc.data();
    const queue = courtData.queue || [];

    // Check if user already has an entry in this court (only for non-admins)
    if (!isAdmin && entrant.ownerUid) {
      const userAlreadyInCourt =
        queue.some((entry) => entry.ownerUid === entrant.ownerUid);

      if (userAlreadyInCourt) {
        throw new Error("You already have an entry in this court");
      }
    }

    // Check for duplicate names
    const isDuplicateName = queue.some((entry) => entry.label === entrant.label);

    if (isDuplicateName) {
      throw new Error("Player with this name already in queue");
    }

    const updatedQueue = [...queue, entrant];

    const previousTopPair = queue.slice(0, 2).map((entry) => entry.id);
    const nextTopPair = updatedQueue.slice(0, 2).map((entry) => entry.id);

    // Set match start time if we now have exactly 2 players, otherwise preserve existing (or null)
    const existingMatchStartTime = courtData.matchStartTime || null;
    const hasSufficientPlayers = nextTopPair.length === 2;
    const topPairChanged =
      previousTopPair.length !== nextTopPair.length ||
      nextTopPair.some((id, index) => id !== previousTopPair[index]);
    const matchStartTime =
      hasSufficientPlayers && (existingMatchStartTime === null || topPairChanged)
        ? Date.now()
        : hasSufficientPlayers
        ? existingMatchStartTime
        : null;

    transaction.update(courtRef, {
      queue: updatedQueue,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Remove a player from the queue
 */
const removePlayerFromCourt = async (courtId, entrantId) => {
  if (!firestore) {
    throw new Error("Firestore is not initialized");
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);

  await runTransaction(firestore, async (transaction) => {
    const courtDoc = await transaction.get(courtRef);

    if (!courtDoc.exists()) {
      throw new Error("Court does not exist");
    }

    const courtData = courtDoc.data();
    const queue = courtData.queue || [];

    const previousTopPair = queue.slice(0, 2).map((entry) => entry.id);

    const updatedQueue = queue.filter((entry) => entry.id !== entrantId);
    if (updatedQueue.length === queue.length) {
      // Player not found, no-op
      return;
    }

    const nextTopPair = updatedQueue.slice(0, 2).map((entry) => entry.id);
    const hasSufficientPlayers = nextTopPair.length === 2;
    const topPairChanged =
      previousTopPair.length !== nextTopPair.length ||
      nextTopPair.some((id, index) => id !== previousTopPair[index]);

    const matchStartTime =
      hasSufficientPlayers && topPairChanged
        ? Date.now()
        : hasSufficientPlayers
        ? courtData.matchStartTime || null
        : null;

    transaction.update(courtRef, {
      queue: updatedQueue,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Update a player's name in the queue
 */
const updatePlayerInCourt = async (courtId, entrantId, newLabel) => {
  if (!firestore) {
    throw new Error("Firestore is not initialized");
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);

  await runTransaction(firestore, async (transaction) => {
    const courtDoc = await transaction.get(courtRef);

    if (!courtDoc.exists()) {
      throw new Error("Court does not exist");
    }

    const courtData = courtDoc.data();
    const queue = courtData.queue || [];

    const entryIndex = queue.findIndex((entry) => entry.id === entrantId);
    if (entryIndex === -1) {
      throw new Error("Player not found");
    }

    // Check for duplicates (excluding the current entry)
    const hasDuplicateLabel = queue.some(
      (entry, index) => index !== entryIndex && entry.label === newLabel,
    );

    if (hasDuplicateLabel) {
      throw new Error("Another player with this name already exists");
    }

    const updatedQueue = [...queue];
    updatedQueue[entryIndex] = {
      ...updatedQueue[entryIndex],
      label: newLabel,
    };

    transaction.update(courtRef, {
      queue: updatedQueue,
      matchStartTime: courtData.matchStartTime || null, // Preserve existing matchStartTime (or null if undefined)
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Advance the court by removing the current match from the front of the queue
 */
const advanceCourt = async (courtId) => {
  if (!firestore) {
    throw new Error("Firestore is not initialized");
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);

  await runTransaction(firestore, async (transaction) => {
    const courtDoc = await transaction.get(courtRef);

    if (!courtDoc.exists()) {
      throw new Error("Court does not exist");
    }

    const courtData = courtDoc.data();
    const queue = courtData.queue || [];

    if (queue.length === 0) {
      transaction.update(courtRef, {
        queue,
        matchStartTime: null,
        lastUpdated: serverTimestamp(),
      });
      return;
    }

    const updatedQueue = queue.slice(2);
    const hasSufficientPlayers = updatedQueue.length >= 2;
    const matchStartTime = hasSufficientPlayers ? Date.now() : null;

    transaction.update(courtRef, {
      queue: updatedQueue,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Reorder court entrants within a single queue
 */
const reorderCourtEntrants = async (courtId, nextQueue) => {
  if (!firestore) {
    throw new Error("Firestore is not initialized");
  }

  const courtRef = doc(firestore, COURTS_COLLECTION, courtId);

  await runTransaction(firestore, async (transaction) => {
    const courtDoc = await transaction.get(courtRef);

    if (!courtDoc.exists()) {
      throw new Error("Court does not exist");
    }

    const courtData = courtDoc.data();
    const previousQueue = courtData.queue || [];

    const seenIds = new Set();
    const sanitisedQueue = [];
    (nextQueue || []).forEach((entrant) => {
      if (!entrant || !entrant.id || seenIds.has(entrant.id)) {
        return;
      }
      sanitisedQueue.push(entrant);
      seenIds.add(entrant.id);
    });

    const previousTopPair = previousQueue.slice(0, 2).map((entry) => entry.id);
    const nextTopPair = sanitisedQueue.slice(0, 2).map((entry) => entry.id);

    const hasSufficientPlayers = nextTopPair.length === 2;
    const topPairChanged =
      previousTopPair.length !== nextTopPair.length ||
      nextTopPair.some((id, index) => id !== previousTopPair[index]);

    const matchStartTime = hasSufficientPlayers
      ? topPairChanged
        ? Date.now()
        : courtData.matchStartTime || null
      : null;

    transaction.update(courtRef, {
      queue: sanitisedQueue,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

export {
  initializeCourts,
  subscribeToCourts,
  addPlayerToCourt,
  removePlayerFromCourt,
  updatePlayerInCourt,
  advanceCourt,
  reorderCourtEntrants,
};
