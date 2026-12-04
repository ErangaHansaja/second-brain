import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { TextInputField } from '@/components/common/TextInputField';
import type { NodeType } from '@/types';

export interface RenameNodeModalProps {
  visible: boolean;
  nodeType?: NodeType;
  initialTitle: string;
  initialDescription?: string | null;
  submitting?: boolean;
  onSave: (
    newTitle: string,
    newDescription: string | null
  ) => void | Promise<void>;
  onCancel: () => void;
}

export function RenameNodeModal({
  visible,
  nodeType = 'entry',
  initialTitle,
  initialDescription = null,
  submitting = false,
  onSave,
  onCancel,
}: RenameNodeModalProps) {
  const isFolder = nodeType === 'folder';
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setTitle(initialTitle);
      setDescription(initialDescription ?? '');
      setError(null);
    }
  }, [visible, initialTitle, initialDescription]);

  const handleSubmit = () => {
    if (submitting) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Title cannot be empty');
      return;
    }
    const trimmedDescription = description.trim();
    const nextDescription = isFolder
      ? trimmedDescription.length > 0
        ? trimmedDescription
        : null
      : null;
    onSave(trimmed, nextDescription);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onCancel} />

        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {isFolder ? 'Edit Folder' : 'Rename Item'}
            </Text>
            <Pressable hitSlop={8} onPress={onCancel} disabled={submitting}>
              <Ionicons name="close" size={20} color={Colors.text.muted} />
            </Pressable>
          </View>

          <TextInputField
            label="Title"
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              if (error) setError(null);
            }}
            placeholder={isFolder ? 'Enter folder title...' : 'Enter new title...'}
            autoFocus
            selectTextOnFocus
            error={error}
            returnKeyType={isFolder ? 'next' : 'done'}
            onSubmitEditing={isFolder ? undefined : handleSubmit}
            style={styles.input}
          />

          {isFolder ? (
            <TextInputField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Short description of this folder (optional)"
              multiline
              numberOfLines={3}
              style={styles.input}
              inputStyle={styles.descriptionInput}
            />
          ) : null}

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.btnPressed,
              ]}
              onPress={onCancel}
              disabled={submitting}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.saveBtn,
                pressed && styles.btnPressed,
                submitting && styles.saveDisabled,
              ]}
              onPress={handleSubmit}
              disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color={Colors.bg.void} />
              ) : (
                <Text style={styles.saveText}>Save</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.bg.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.bg.elevated,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    padding: Spacing.lg,
    zIndex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
  },
  input: {
    marginBottom: Spacing.md,
  },
  descriptionInput: {
    minHeight: 88,
    maxHeight: 96,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  cancelBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
  },
  cancelText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
  },
  saveBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.tier.core,
    minWidth: 76,
    alignItems: 'center',
  },
  saveDisabled: {
    opacity: 0.7,
  },
  saveText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.bg.void,
  },
  btnPressed: {
    opacity: 0.8,
  },
});
