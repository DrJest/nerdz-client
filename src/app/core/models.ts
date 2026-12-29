export type BoardType = 'user' | 'project';
/** what a user is online with */
export type Device = 'mobile' | 'desktop';
export interface Envelope<T> { data: T; message: string; humanMessage: string; status: number; success: boolean; }
export interface Info {
  id: number; owner: Info | null; name: string; username: string; website: string; image: string;
  closed: boolean; type: BoardType; board: string;
}
/** a reaction everyone can use: from is who uploaded it, null for the basic ones */
export interface ReactionImage { name: string; url: string; still: string; width: number; height: number; from?: { id: number; username: string } | null; }
/** a reaction to a message, with how many users added it */
export interface Reaction extends ReactionImage { count: number; reacted: boolean; }
export interface Comment {
  hcid: number; hpid: number; from: Info; to: Info; message: string; lang: string; timestamp: number;
  canEdit: boolean; canDelete: boolean; rate: number; vote: number; revisions: number; reactions?: Reaction[];
}
export interface Post {
  hpid: number; pid: number; message: string; lang: string; news: boolean; closed: boolean;
  from: Info; to: Info; rate: number; vote: number; revisions: number; comments: number;
  timestamp: number; type: BoardType; canComment: boolean;
  /** false when the user already bookmarked (or lurks) the post */
  canBookmark: boolean; canLurk: boolean;
  canEdit: boolean; canDelete: boolean; locked: boolean; matchedComments?: Comment[] | null; reactions?: Reaction[];
}
export interface Relation {
  following: boolean; follower: boolean; blacklisted: boolean; whitelisted: boolean;
  followers: number; followings: number;
}
export interface UserInfo {
  info: Info; contacts: Record<string, string>; relation: Relation | null;
  personal: {
    online: boolean; devices?: Device[] | null; username: string; name: string; surname: string; birthday: string;
    interests: string[] | null; quotes: string[] | null; biography: string;
  };
}
export interface ProjectInfo {
  info: Info;
  details: {
    description: string; goal: string; website: string; photo: string; open: boolean; creationTime: string;
    members: number; followers: number; following: boolean; member: boolean; owner: boolean;
  } | null;
}
export interface Notification {
  /** from: null for the votes */
  type: string; from: { id: number; username: string } | null; board: { type: BoardType; id: number; name: string };
  /** hcid: the comment that got the reaction or the votes; pmid: the private message */
  pid?: number; hpid?: number; hcid?: number; pmid?: number; votes?: number; timestamp: number; time: string; read: boolean; count: number;
  others: string[]; preview: string; previewFrom?: string;
}
export interface Conversation { from: Info; to: Info; lastMessage: string; timestamp: number; toRead: boolean; }
export interface Pm { pmid: number; from: Info; to: Info; message: string; timestamp: number; toRead: boolean; rate: number; vote: number; reactions?: Reaction[]; }
export interface Vote { user: Info; vote: number; }
export interface Hashtag { tag: string; }
/** trending: what people talk about now, it can be empty; an API without it (1.10.0) has only the most used ever, popular */
export interface Trends { trending?: Hashtag[]; popular: Hashtag[]; newest: Hashtag[]; }
export type Settings = Record<string, string | boolean | string[]> & { languages: string[]; timezones: string[] };
/** the name that identifies a board in a URL */
export const boardName = (i: Info) => (i.type === 'project' ? i.name : i.username);
export const boardLink = (i: Info) => [i.type === 'project' ? '/p' : '/u', boardName(i)];
