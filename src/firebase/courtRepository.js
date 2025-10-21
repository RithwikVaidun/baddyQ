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
      playing: [],
      waiting: [],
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
            playing: snapshot.data().playing || [],
            waiting: snapshot.data().waiting || [],
            matchStartTime: snapshot.data().matchStartTime || null,
          };
        } else {
          // Initialize court if it doesn't exist
          courtsData[courtId] = {
            playing: [],
            waiting: [],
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
    const playing = courtData.playing || [];
    const waiting = courtData.waiting || [];

    // Check if user already has an entry in this court (only for non-admins)
    if (!isAdmin && entrant.ownerUid) {
      const userAlreadyInCourt =
        playing.some((p) => p.ownerUid === entrant.ownerUid) ||
        waiting.some((w) => w.ownerUid === entrant.ownerUid);

      if (userAlreadyInCourt) {
        throw new Error("You already have an entry in this court");
      }
    }

    // Check for duplicate names
    const isDuplicateName =
      playing.some((p) => p.label === entrant.label) ||
      waiting.some((w) => w.label === entrant.label);

    if (isDuplicateName) {
      throw new Error("Player with this name already in queue");
    }

    // Add to playing if less than 2, otherwise add to waiting
    if (playing.length < 2) {
      playing.push(entrant);
    } else {
      waiting.push(entrant);
    }

    // Set match start time if we now have exactly 2 players, otherwise preserve existing (or null)
    const matchStartTime =
      playing.length === 2 ? Date.now() : courtData.matchStartTime || null;

    transaction.update(courtRef, {
      playing,
      waiting,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Remove a player from either playing or waiting queue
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
    let playing = courtData.playing || [];
    let waiting = courtData.waiting || [];

    // Try to remove from playing first
    const updatedPlaying = playing.filter((p) => p.id !== entrantId);
    const removedFromPlaying = updatedPlaying.length < playing.length;

    // Try to remove from waiting
    const updatedWaiting = waiting.filter((w) => w.id !== entrantId);
    const removedFromWaiting = updatedWaiting.length < waiting.length;

    if (!removedFromPlaying && !removedFromWaiting) {
      // Player not found, do nothing
      return;
    }

    // If removed from playing and there's someone waiting, add them to playing
    let newPlayerAdded = false;
    if (removedFromPlaying && updatedWaiting.length > 0) {
      const nextPlayer = updatedWaiting[0];
      updatedPlaying.push(nextPlayer);
      updatedWaiting.shift(); // Remove the first player from waiting
      newPlayerAdded = true;
    }

    // Set match start time - reset when a new match starts
    let matchStartTime;
    if (updatedPlaying.length === 2) {
      // If a new player just joined from the queue, start a new match timer
      // Otherwise, clear the timer (match ended)
      matchStartTime = newPlayerAdded ? Date.now() : null;
    } else {
      matchStartTime = null;
    }

    transaction.update(courtRef, {
      playing: updatedPlaying,
      waiting: updatedWaiting,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Update a player's name in either playing or waiting queue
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
    const playing = courtData.playing || [];
    const waiting = courtData.waiting || [];

    // Check if player is in playing
    const playingIndex = playing.findIndex((p) => p.id === entrantId);
    const waitingIndex = waiting.findIndex((w) => w.id === entrantId);

    if (playingIndex === -1 && waitingIndex === -1) {
      throw new Error("Player not found");
    }

    // Check for duplicates (excluding the current entry)
    const isDuplicateInPlaying = playing.some(
      (p, index) => p.label === newLabel && index !== playingIndex,
    );
    const isDuplicateInWaiting = waiting.some(
      (w, index) => w.label === newLabel && index !== waitingIndex,
    );

    if (isDuplicateInPlaying || isDuplicateInWaiting) {
      throw new Error("Another player with this name already exists");
    }

    // Update the entry in the appropriate array
    if (playingIndex !== -1) {
      playing[playingIndex] = { ...playing[playingIndex], label: newLabel };
    } else {
      waiting[waitingIndex] = { ...waiting[waitingIndex], label: newLabel };
    }

    transaction.update(courtRef, {
      playing,
      waiting,
      matchStartTime: courtData.matchStartTime || null, // Preserve existing matchStartTime (or null if undefined)
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Advance the court (move waiting players to playing)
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
    const waiting = courtData.waiting || [];

    if (waiting.length === 0) {
      // Nothing to advance
      transaction.update(courtRef, {
        playing: [],
        matchStartTime: null,
        lastUpdated: serverTimestamp(),
      });
      return;
    }

    // Take first 2 from waiting
    const nextPlaying = waiting.slice(0, 2);
    const remainingWaiting = waiting.slice(2);

    // Set match start time if we have 2 players, otherwise clear it
    const matchStartTime = nextPlaying.length === 2 ? Date.now() : null;

    transaction.update(courtRef, {
      playing: nextPlaying,
      waiting: remainingWaiting,
      matchStartTime,
      lastUpdated: serverTimestamp(),
    });
  });
};

/**
 * Reorder playing and waiting entrants
 */
const reorderCourtEntrants = async (courtId, nextPlaying, nextWaiting) => {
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
    const previousPlaying = courtData.playing || [];

    const seenIds = new Set();
    const sanitisedPlaying = [];
    (nextPlaying || []).forEach((entrant) => {
      if (!entrant || seenIds.has(entrant.id) || sanitisedPlaying.length >= 2) {
        return;
      }
      sanitisedPlaying.push(entrant);
      seenIds.add(entrant.id);
    });

    const sanitisedWaiting = [];
    (nextWaiting || []).forEach((entrant) => {
      if (!entrant || seenIds.has(entrant.id)) {
        return;
      }
      sanitisedWaiting.push(entrant);
      seenIds.add(entrant.id);
    });

    const previousIdSet = new Set(previousPlaying.map((entrant) => entrant.id));
    const nextIdSet = new Set(sanitisedPlaying.map((entrant) => entrant.id));
    const sameParticipants =
      previousIdSet.size === nextIdSet.size &&
      [...nextIdSet].every((id) => previousIdSet.has(id));

    let matchStartTime = null;
    if (sanitisedPlaying.length === 2) {
      if (sameParticipants && courtData.matchStartTime) {
        matchStartTime = courtData.matchStartTime;
      } else {
        matchStartTime = Date.now();
      }
    }

    transaction.update(courtRef, {
      playing: sanitisedPlaying,
      waiting: sanitisedWaiting,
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
